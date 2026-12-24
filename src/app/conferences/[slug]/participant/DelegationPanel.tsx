'use client';

// Delegation panel: ONE card for advisors, head delegates and plain delegates
// (25 Sep 2026). The roster comes from my_delegation_roster(p_society), which
// any member of the delegation may call. Leaders get delegation/LeaderCard
// (with the allocation swap and, while the conference allows leader imports,
// DelegationImportPopup); plain members get delegation/member/MemberDelegationCard.
// Visibility of every row is granted by the database's policies, so this just
// works with the viewer's own authed client.

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight } from 'lucide-react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { useDelegationImport } from './DelegationImportCard';
import DelegationImportPopup from './DelegationImportPopup';
import { DELEGATE_ADDED_EVENT } from './delegation/overview/AddDelegatePanel';
import { announceDelegationChanged } from './delegation/delegationEvents';
import LeaderCard from './delegation/LeaderCard';
import MemberDelegationCard from './delegation/member/MemberDelegationCard';
import type { ParticipantAllocation, ParticipantCommittee } from './types';
import { cardStyle, STROKE } from './delegation/leaderKit';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { loadSlotArtIndex, artFromIndex, slotArtKey, type SlotArtIndex } from '@/lib/slotGroups';
import { SectionCardSkeleton } from '@/components/Skeleton';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';
import {
  POOL_MEMBER_SELECT,
  type PoolMember,
} from '@/app/manage/[slug]/allocations/delegationShared';
import { SectionCard, OUTFIT, formatReleaseDate } from './shared';

interface Society {
  id: string;
  name: string;
  spots_purchased: number;
}

// An open swap_request row on conference_requests, the pending line's shape.
interface SwapActivityRow {
  id: string;
  user_id: string;
  created_at: string;
  metadata: { society_id?: string; member_a?: string; member_b?: string; action?: string; member?: string };
}

// ── The roster (my_delegation_roster) ───────────────────────────────────────

type RosterRole = 'faculty-advisor' | 'head-delegate' | 'delegate';

export interface RosterMember {
  application_id: string;
  is_me: boolean;
  claimed: boolean;
  name: string;
  avatar_url: string | null;
  role: RosterRole;
  status: string;
  payment_status: string | null;
  allocation: {
    committee: string | null;
    committee_abbr: string | null;
    country_name: string | null;
    country_code: string | null;
    sent: boolean | null;
  } | null;
}

/** An unsent allocation never shows to a member (prompt 84, note 34): the same
 *  rule as the Overview and the allocation reveal (allocation_sent). The seat is
 *  dropped, so the member reads "No seat yet" until the organisers send it.
 *  A leader's own placing tools keep the seats they placed (leader placement
 *  stores them unsent until the organisers send them). */
export function sentSeatsOnly(members: RosterMember[]): RosterMember[] {
  return members.map(m => (m.allocation && m.allocation.sent !== true ? { ...m, allocation: null } : m));
}

interface Roster {
  society_name: string | null;
  is_leader: boolean;
  members: RosterMember[];
}


// ── Member row ───────────────────────────────────────────────────────────────
// MyMUN's members table in Gavelling's shape (26 Sep 2026): one row per member
// with three columns from 520px of card width (member, assignment as a round
// flag with the country and the committee acronym over its full name, the
// application as icon + word with payment beneath), stacked on phones. No
// pills, no ellipsis on a name.


// ── Panel ────────────────────────────────────────────────────────────────────

export interface DelegationPanelProps {
  conferenceId: string;
  conferenceSlug: string;
  societyId: string;
  allocationSwapMode: string;
  /** A delegate's own context for the member card (5B): the conference's
   *  committees (logos), their seat and who paid their fee. */
  member?: { committees: ParticipantCommittee[]; myAllocation: ParticipantAllocation | null; selfPaid: boolean };
}

/** The Delegation section's card (owner, 20 Oct 2026: its own section again,
 *  second after Overview). The parent's Pane shows or hides it; it stays
 *  mounted, so its reads survive a switch. */
export default function DelegationPanel({ conferenceId, conferenceSlug, societyId, allocationSwapMode, member }: DelegationPanelProps) {
  const { user, session } = useAuth();
  const router = useRouter();

  // ── The roster, for every member (my_delegation_roster) ──────────────────
  // Every hook in this component sits ABOVE the early returns further down.
  const [roster, setRoster] = useState<Roster | null>(null);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [conferenceAcronym, setConferenceAcronym] = useState('');

  const loadRoster = useCallback(async () => {
    if (!societyId) return;
    try {
      const client = await getFreshAuthedClient();
      if (!client) return;
      const { data, error } = await client.rpc('my_delegation_roster', { p_society: societyId });
      if (error) throw error;
      const a = (data ?? {}) as { ok?: boolean; message?: string; society_name?: string; is_leader?: boolean; members?: RosterMember[] };
      if (a.ok !== true) {
        setRosterError(plainOrFallback(a.message, 'Your delegation could not be read. Refresh the page to try again.'));
        return;
      }
      setRoster({ society_name: a.society_name ?? null, is_leader: a.is_leader === true, members: Array.isArray(a.members) ? a.members : [] });
      setRosterError(null);
    } catch (e) {
      setRosterError(friendlyError(e, 'Your delegation could not be read. Refresh the page to try again.'));
    }
  }, [societyId]);

  useEffect(() => { void loadRoster(); }, [loadRoster]);

  const isLeader = !!roster?.is_leader;
  // Leader imports (DelegationImportCard's read), only for a leader.
  const delegationImport = useDelegationImport(isLeader ? societyId : null);
  const importAvailable = isLeader && !!delegationImport.leader?.enabled;

  useEffect(() => {
    if (!importAvailable || conferenceAcronym || !session) return;
    let cancelled = false;
    void getAuthedClient(session.access_token)
      .from('conferences').select('acronym, full_name').eq('id', conferenceId).maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data) return;
        const c = data as { acronym?: string | null; full_name?: string | null };
        setConferenceAcronym((c.acronym ?? '').trim() || (c.full_name ?? '').trim());
      });
    return () => { cancelled = true; };
  }, [importAvailable, conferenceAcronym, session, conferenceId]);

  const [society, setSociety] = useState<Society | null>(null);
  const [members, setMembers] = useState<PoolMember[]>([]);
  const [, setCoveredIds] = useState<Set<string>>(new Set());
  // True once the leader extras were read once. Only the FIRST read shows the
  // skeleton: every later read (an import, a swap, a role change, a stepper
  // tap) swaps the data in place and never unmounts the leader card.
  const [leaderLoaded, setLeaderLoaded] = useState(false);
  const userId = user?.id ?? null;
  const [pendingSwapRequest, setPendingSwapRequest] = useState<SwapActivityRow | null>(null);
  // Custom seat / group crests for the committees this delegation sits in,
  // keyed by committee + seat (`src/lib/slotGroups.ts`).
  const [seatArt, setSeatArt] = useState<SlotArtIndex>(() => new Map());
  const seatLogoFor = useCallback((m: PoolMember): string | null => {
    if (!m.assigned_committee_id || !m.assigned_country_code) return null;
    const art = artFromIndex(seatArt.get(slotArtKey(m.assigned_committee_id, m.assigned_country_code)), m.assigned_country_code);
    return art.kind === 'logo' ? art.url : null;
  }, [seatArt]);

  const load = useCallback(async () => {
    if (!societyId || !userId) return;
    // A plain delegate reads only the roster; the leader extras below need
    // the leaders' RLS and are skipped for everyone else.
    if (!isLeader) return;
    // Keyed on the user id, the client made at call time (CLAUDE.md, Auth clients).
    const supabase = await getFreshAuthedClient();
    if (!supabase) return;
    const [{ data: societyRow }, { data: memberRows }, { data: coveredRows }] = await Promise.all([
      supabase.from('societies').select('id, name, spots_purchased').eq('id', societyId).maybeSingle(),
      supabase.from('applications').select(POOL_MEMBER_SELECT).eq('society_id', societyId).in('status', ['accepted', 'assigned', 'checked-in']),
      supabase.rpc('society_credit_covered_apps', { p_society: societyId }),
    ]);
    const memberList = (memberRows ?? []) as unknown as PoolMember[];
    setSociety((societyRow as Society | null) ?? null);
    setMembers(memberList);
    setCoveredIds(new Set((coveredRows ?? []) as string[]));
    setLeaderLoaded(true);
    const ccIds = memberList.map(m => m.assigned_committee_id).filter((id): id is string => !!id);
    void loadSlotArtIndex(supabase, ccIds).then(setSeatArt).catch(() => {});
  }, [societyId, userId, isLeader]);

  useEffect(() => { void load(); }, [load]);

  // "Add delegate" on the leader Overview (AddDelegatePanel) added someone by
  // name and email: read the roster, the members and the imports again.
  const reloadImport = delegationImport.reload;
  useEffect(() => {
    const onAdded = () => { void loadRoster(); void load(); void reloadImport(); };
    window.addEventListener(DELEGATE_ADDED_EVENT, onAdded);
    return () => window.removeEventListener(DELEGATE_ADDED_EVENT, onAdded);
  }, [loadRoster, load, reloadImport]);

  // The delegation's open swap_request (conferences that approve swaps). RLS
  // lets any leader of this society read conference_requests rows of kind
  // 'swap_request' whose metadata->>'society_id' matches their society, so
  // every leader sees the same line. Self-serve swaps leave no row any more
  // (owner, 21 Oct 2026), so there is no "swapped on" notice either.
  const loadSwapActivity = useCallback(async () => {
    if (!societyId || !isLeader) return;
    const supabase = await getFreshAuthedClient();
    if (!supabase) return;
    const { data: reqData } = await supabase
      .from('conference_requests')
      .select('id, user_id, created_at, metadata')
      .eq('conference_id', conferenceId)
      .eq('kind', 'swap_request')
      .eq('status', 'open')
      .eq('metadata->>society_id', societyId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setPendingSwapRequest((reqData as SwapActivityRow | null) ?? null);
  }, [societyId, conferenceId, isLeader]);

  useEffect(() => { loadSwapActivity(); }, [loadSwapActivity]);

  // The roster; the server already puts the viewer first.
  const rosterMembers = useMemo(() => roster?.members ?? [], [roster]);
  const delegatePool = useMemo(() => members.filter(m => m.role === 'delegate' || m.role === 'head-delegate'), [members]);
  const paidCount = delegatePool.filter(m => m.payment_status === 'paid').length;

  const pendingRequesterName = pendingSwapRequest
    ? members.find(m => m.user_id === pendingSwapRequest.user_id)?.profiles?.display_name ?? 'A delegation leader'
    : null;

  // Modals belong to the panel, not to a section: they render in every state.
  const overlays = (
    <>
      {importOpen && importAvailable && delegationImport.leader && (
        <DelegationImportPopup
          societyId={societyId}
          data={delegationImport.leader}
          reload={delegationImport.reload}
          conferenceAcronym={conferenceAcronym || 'this conference'}
          userEmail={user?.email ?? null}
          onPledgeMore={() => { setImportOpen(false); router.push(`/conferences/${conferenceSlug}/pay?open=spots`); }}
          onAdvisorsMore={() => { setImportOpen(false); router.push(`/conferences/${conferenceSlug}/pay?open=advisors`); }}
          onImported={() => { void loadRoster(); void load(); announceDelegationChanged(); }}
          onClose={() => setImportOpen(false)}
        />
      )}
    </>
  );

  if (!roster && rosterError) {
    return (
      <>
        <SectionCard>
          <p className="text-sm" role="alert" style={{ color: '#8B2020', fontFamily: OUTFIT, margin: 0 }}>{rosterError}</p>
        </SectionCard>
        {overlays}
      </>
    );
  }

  // The first read only: a grey skeleton. Every later read swaps the data in place.
  if (!roster || (isLeader && !leaderLoaded)) {
    return <><SectionCardSkeleton />{overlays}</>;
  }

  const societyName = roster.society_name ?? society?.name ?? 'Delegation';
  return renderFull();

  // The full card, drawn once per render. A leader gets the roster card
  // (delegation/LeaderCard.tsx, taste board 1A) with the swap tools under its
  // table; every other member gets the 5B card (delegation/member).
  function renderFull() {
  if (isLeader && roster) {
    // Swap allocations lives in the People table's header (PeopleTable owns
    // the mode and runs the swap on the second pick, owner 21 Oct 2026). An
    // open swap request (a conference that approves swaps) is one line under
    // the table.
    const swapTools = pendingSwapRequest ? (
      <div className="flex items-start gap-2.5" style={{ ...cardStyle, padding: '16px 22px' }}>
        <ArrowLeftRight size={16} strokeWidth={STROKE} style={{ color: 'color-mix(in srgb, var(--gv-accent) 72%, #1C1410)', flexShrink: 0, marginTop: 3 }} aria-hidden />
        {/* Deliberately NOT CV-linked: the two names come from the request's
            metadata as bare strings with no user id. */}
        <p className="text-[14px] [overflow-wrap:anywhere]" style={{ color: '#1C1410', fontFamily: OUTFIT, margin: 0 }}>
          {pendingSwapRequest.metadata.action
            ? <>An allocation change for {pendingSwapRequest.metadata.member ?? 'a delegate'}</>
            : <>Swap of {pendingSwapRequest.metadata.member_a ?? 'a delegate'} and {pendingSwapRequest.metadata.member_b ?? 'a delegate'}</>} requested by {pendingRequesterName} on {formatReleaseDate(new Date(pendingSwapRequest.created_at).getTime())}.{' '}
          <span style={{ color: '#6B5F52' }}>The organising team makes it.</span>
        </p>
      </div>
    ) : null;
    return (
      <LeaderCard
        conferenceId={conferenceId}
        conferenceSlug={conferenceSlug}
        societyId={societyId}
        societyName={societyName}
        members={rosterMembers}
        pool={members}
        paidCount={paidCount}
        seatLogoFor={seatLogoFor}
        importAvailable={importAvailable}
        onImport={() => setImportOpen(true)}
        onChanged={async () => { await Promise.all([loadRoster(), load(), loadSwapActivity()]); }}
        allocationSwapMode={allocationSwapMode}
        swapTools={swapTools}
        overlays={overlays}
      />
    );
  }
  // A member who does not lead: the 5B card (delegation/member).
  return (
    <>
      <MemberDelegationCard
        conferenceId={conferenceId}
        conferenceSlug={conferenceSlug}
        societyId={societyId}
        societyName={societyName}
        members={sentSeatsOnly(rosterMembers)}
        committees={member?.committees}
        myAllocation={member?.myAllocation ?? null}
        selfPaid={member?.selfPaid ?? false}
      />
      {overlays}
    </>
  );
  }
}
