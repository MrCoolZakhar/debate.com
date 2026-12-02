'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ChevronLeft, Check, CheckCircle2, CircleDashed, Clock, Trash2 } from 'lucide-react';
import MoneyMark from '@/app/manage/[slug]/allocations/MoneyMark';
import { useConferenceMoney, moneyState } from '@/lib/applicationMoney';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { useAuth } from '@/components/AuthProvider';
import { isPaymentsLive } from '@/lib/payments';
import type { Conference } from '@/app/manage/[slug]/layout';
import { queueEventEmail, notifyIfNeeded, turnOnDefaultEmail } from '@/lib/emailEvents';
import { useDraftNotices, DraftNoticeList } from '@/components/DraftNotice';
import { useConfirmModal } from '@/components/ConfirmModal';
import {
  OUTFIT, MONO, POOL_MEMBER_SELECT, POOL_SPOTS_COLUMN,
  poolForRole, fillFreeSpots, fetchSearchPool, fetchAdvisorPool, performSwap, markApplicationPaid,
  markNotAttending, undoNotAttending, removeFromDelegation, pledgeSatisfied, eligibleTransferRecipients,
  SectionLabel, DraggableChip, WaivedChip, NotAttendingChip, PaidSlotChip, OpenSlot, SwapConfirmModal, ModalOverlay, pledgeText,
  type PoolMember, type SearchApp,
} from '@/app/manage/[slug]/allocations/delegationShared';
import { PersonAvatar } from '@/app/manage/[slug]/allocations/assignmentKit';
import { NEU, NEU_GRADIENTS, NeuCard, NeuInset, NeuButton, NeuIconDisc } from '@/components/neu';
import { StackedName, committeeShortName, byAppliedAt } from '@/app/manage/[slug]/allocations/displayNames';
import { Users } from 'lucide-react';
import DelegationPopupLink from '@/app/manage/[slug]/DelegationPopupLink';
import { keepIfSame, useLiveRefresh } from '@/app/manage/[slug]/applications/delegations/useLiveRefresh';

function isHeadDelegate(m: PoolMember): boolean {
  return m.is_head_delegate || m.role === 'head-delegate';
}

// ── Types ────────────────────────────────────────────────────────────────────

interface Society {
  id: string;
  name: string;
  spots_purchased: number;
  advisor_spots_purchased: number;
}

// ── Card grid ────────────────────────────────────────────────────────────────

function DelegationCard({ society, members, hasUnseenSwap, isEmpty, onClick, onDelete, onPopupClosed }: {
  society: Society; members: PoolMember[]; hasUnseenSwap: boolean; isEmpty: boolean; onClick: () => void; onDelete: () => void;
  /** The delegation pop-up opened from the name closed: re-read. */
  onPopupClosed?: () => void;
}) {
  const advisorCount = members.filter(m => m.role === 'faculty-advisor').length;
  const headDelCount = members.filter(m => m.is_head_delegate || m.role === 'head-delegate').length;
  const totalDelegates = members.filter(m => (m.role === 'delegate' || m.role === 'head-delegate') && m.attending).length;
  const pledgePending = members.some(m => !!m.pledge_type && !pledgeSatisfied(m));

  return (
    <NeuCard hover onClick={onClick} className="relative" style={{ padding: 20, cursor: 'pointer' }}>
      {isEmpty && (
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          title="Delete this empty delegation"
          aria-label="Delete this empty delegation"
          className="absolute focus:outline-none rounded-full"
          style={{ top: 12, right: 12, width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8B2020', backgroundColor: NEU.surface, boxShadow: NEU.outSm, zIndex: 1 }}
        >
          <Trash2 size={13} />
        </button>
      )}
      <div className="flex items-center gap-3 mb-3.5">
        <NeuIconDisc gradient={NEU_GRADIENTS.forest} icon={Users} size={38} />
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {hasUnseenSwap && (
            <span
              title="New allocation swap activity"
              className="flex-shrink-0"
              style={{ width: 7, height: 7, borderRadius: '9999px', backgroundColor: NEU.deepGold }}
            />
          )}
          <p className="font-black text-base [overflow-wrap:anywhere]" style={{ color: NEU.ink, fontFamily: OUTFIT, maxWidth: isEmpty ? '80%' : undefined }}>
            <DelegationPopupLink societyId={society.id} onClosed={onPopupClosed}>{society.name}</DelegationPopupLink>
          </p>
        </div>
        {pledgePending && (
          <span
            className="flex-shrink-0 inline-flex items-center gap-1"
            style={{ fontSize: 12, fontWeight: 700, color: '#9A6B2F', fontFamily: OUTFIT, whiteSpace: 'nowrap' }}
          >
            <Clock size={14} strokeWidth={2.4} aria-hidden="true" />
            Spots not paid yet
          </span>
        )}
        {isEmpty && !pledgePending && (
          <span
            className="flex-shrink-0 inline-flex items-center gap-1"
            style={{ fontSize: 12, fontWeight: 700, color: NEU.inkSoft, fontFamily: OUTFIT, whiteSpace: 'nowrap', marginRight: isEmpty ? 30 : undefined }}
          >
            <CircleDashed size={14} strokeWidth={2.4} aria-hidden="true" />
            Empty
          </span>
        )}
      </div>
      <NeuInset small className="flex flex-col gap-1.5 px-3.5 py-3">
        {([
          ['Advisors', advisorCount],
          ['Head Delegates', headDelCount],
          ['Total Delegates', totalDelegates],
          ['Paid Spots', society.spots_purchased],
        ] as [string, number][]).map(([label, value]) => (
          <div key={label} className="flex items-center justify-between">
            <span className="text-xs" style={{ color: NEU.muted, fontFamily: OUTFIT }}>{label}</span>
            <span className="text-sm font-bold" style={{ color: NEU.ink, fontFamily: OUTFIT, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
          </div>
        ))}
      </NeuInset>
    </NeuCard>
  );
}

// ── Advisor transfer picker (F18) ───────────────────────────────────────────
// ConfirmModal-based flow: this picker narrows down to a recipient, then the
// caller runs a second ConfirmModal (useConfirmModal) to finalize the swap.

function AdvisorTransferModal({
  advisor, pool, onClose, onPick,
}: {
  advisor: PoolMember; pool: SearchApp[]; onClose: () => void; onPick: (recipient: SearchApp) => void;
}) {
  const [query, setQuery] = useState('');
  // Only unpaid, attending advisors can meaningfully receive a paid spot —
  // waived or already-paid advisors have no use for it.
  const eligible = eligibleTransferRecipients(pool).filter(a => a.id !== advisor.id);
  const results = eligible
    .filter(a => (a.profiles?.display_name ?? a.invited_name ?? '').toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <ModalOverlay onClose={onClose}>
      <div
        className="p-6"
        style={{ width: 'min(92vw, 440px)', backgroundColor: NEU.surface, borderRadius: 24, maxHeight: '80dvh', overflowY: 'auto', boxShadow: `${NEU.out}, 0 24px 60px rgba(27,56,40,0.28)` }}
      >
        <h3 className="font-black text-base mb-1" style={{ color: NEU.ink, fontFamily: OUTFIT }}>Transfer Spot</h3>
        <p className="text-xs mb-4" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
          Pick another accepted faculty advisor to receive {advisor.profiles?.display_name ?? advisor.invited_name ?? 'this advisor'}&apos;s paid spot.
        </p>
        <NeuInset className="mb-3 px-3.5 py-2.5" style={{ borderRadius: 999 }}>
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search advisors..."
            autoFocus
            className="w-full text-sm outline-none"
            style={{ backgroundColor: 'transparent', color: NEU.ink, fontFamily: OUTFIT }}
          />
        </NeuInset>
        <div className="flex flex-col gap-1.5" style={{ maxHeight: 260, overflowY: 'auto' }}>
          {eligible.length === 0 ? (
            <p className="text-xs py-2" style={{ color: NEU.muted, fontFamily: OUTFIT }}>No unpaid delegates to receive this spot.</p>
          ) : results.length === 0 ? (
            <p className="text-xs py-2" style={{ color: NEU.muted, fontFamily: OUTFIT }}>No matches.</p>
          ) : results.map(a => (
            <NeuInset key={a.id} small className="flex items-center justify-between gap-2 px-3 py-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {/* Static NeuInset row; TRANSFER is a sibling button. Plain link. */}
                <PersonAvatar name={a.profiles?.display_name ?? a.invited_name ?? 'Unknown'} url={a.profiles?.avatar_url ?? null} size={30} userId={a.user_id} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold [overflow-wrap:anywhere]" style={{ color: NEU.ink, fontFamily: OUTFIT }}>{a.profiles?.display_name ?? a.invited_name ?? 'Unknown'}</p>
                  <p className="text-xs [overflow-wrap:anywhere]" style={{ color: NEU.muted, fontFamily: OUTFIT }}>{a.societies?.name ?? 'Independent'}</p>
                </div>
              </div>
              <NeuButton onClick={() => onPick(a)} style={{ padding: '7px 14px', fontSize: 10.5, letterSpacing: 0 }}>Transfer</NeuButton>
            </NeuInset>
          ))}
        </div>
        <button
          onClick={onClose}
          className="w-full mt-4 rounded-full py-2.5 font-bold text-sm focus:outline-none"
          style={{ border: 'none', color: NEU.ink, backgroundColor: NEU.surface, boxShadow: NEU.outSm, fontFamily: OUTFIT, letterSpacing: 0 }}
        >
          Cancel
        </button>
      </div>
    </ModalOverlay>
  );
}

// ── DelegationsView ──────────────────────────────────────────────────────────

interface DelegationsViewProps {
  conference: Conference;
  showFlash: (kind: 'ok' | 'err', msg: string) => void;
  /** Open this delegation on arrival (Applications → "Open in Allocations"). */
  initialSocietyId?: string | null;
}

export default function DelegationsView({ conference, showFlash, initialSocietyId = null }: DelegationsViewProps) {
  const { session } = useAuth();
  /** The stable half of `session`. AuthProvider replaces the session OBJECT on
   *  every auth event (token refresh, tab focus); the token is a string and
   *  only changes when it really changes, so it is what loader deps key on.
   *  The action handlers below keep using `session` — they need `session.user`
   *  and they run on a click, not off a dependency array. */
  const accessToken = session?.access_token;
  const paymentsLive = isPaymentsLive(conference.id, conference.connect_onboarding_status, conference.payment_method, conference.platform_collects);
  const [societies, setSocieties] = useState<Society[]>([]);
  const [members, setMembers] = useState<PoolMember[]>([]);
  // The advisors' payment word reads the invoices (src/lib/applicationMoney.ts).
  const { money } = useConferenceMoney(conference.id);
  const [searchPool, setSearchPool] = useState<SearchApp[]>([]);
  const [advisorPool, setAdvisorPool] = useState<SearchApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(initialSocietyId);
  // A deep link (?delegation=) that arrives after mount opens that delegation.
  const [seenInitialId, setSeenInitialId] = useState(initialSocietyId);
  if (initialSocietyId !== seenInitialId) {
    setSeenInitialId(initialSocietyId);
    if (initialSocietyId) setExpandedId(initialSocietyId);
  }
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [dragMemberId, setDragMemberId] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [swapConfirm, setSwapConfirm] = useState<{ sourceId: string; targetId: string } | null>(null);
  const [advisorTransferPicker, setAdvisorTransferPicker] = useState<PoolMember | null>(null);
  const [unseenSwapSocietyIds, setUnseenSwapSocietyIds] = useState<Set<string>>(new Set());
  // Total application count per society, ANY status (unlike `members`, which
  // is accepted/assigned only). A society only counts as empty and eligible
  // for deletion when nobody, at any stage of the pipeline, references it.
  const [societyAppCounts, setSocietyAppCounts] = useState<Map<string, number>>(new Map());
  const { draftNotices, pushDraftNotice, dismissDraftNotice } = useDraftNotices();
  const { confirm, modal: confirmModal } = useConfirmModal();

  // Monotonic guard so a slow older load never overwrites a newer one.
  const loadSeqRef = useRef(0);

  const loadData = useCallback(async (opts?: { silent?: boolean }) => {
    if (!conference || !accessToken) return;
    const seq = ++loadSeqRef.current;
    // silent: background refresh, keeps the list mounted (no spinner wipe,
    // expanded delegation and scroll survive).
    if (!opts?.silent) setLoading(true);
    const supabase = getAuthedClient(accessToken);

    const [socRes, memberRes, search, advisors, swapReqRes, allSocietyAppsRes] = await Promise.all([
      supabase
        .from('societies')
        .select('id, name, spots_purchased, advisor_spots_purchased')
        .eq('conference_id', conference.id)
        .order('name', { ascending: true }),
      supabase
        .from('applications')
        .select(POOL_MEMBER_SELECT)
        .eq('conference_id', conference.id)
        .in('status', ['accepted', 'assigned'])
        .not('society_id', 'is', null),
      fetchSearchPool(supabase, conference.id),
      fetchAdvisorPool(supabase, conference.id),
      supabase
        .from('conference_requests')
        .select('metadata')
        .eq('conference_id', conference.id)
        .eq('kind', 'swap_request')
        .eq('seen_by_organizer', false),
      supabase
        .from('applications')
        .select('society_id')
        .eq('conference_id', conference.id)
        .neq('status', 'payment_pending') // Pay when they apply: not sent yet (prompt 8)
        .not('society_id', 'is', null),
    ]);

    if (seq !== loadSeqRef.current) return; // stale response

    setSocieties((socRes.data ?? []) as unknown as Society[]);
    setMembers((memberRes.data ?? []) as unknown as PoolMember[]);
    const countMap = new Map<string, number>();
    for (const row of (allSocietyAppsRes.data ?? []) as { society_id: string }[]) {
      countMap.set(row.society_id, (countMap.get(row.society_id) ?? 0) + 1);
    }
    setSocietyAppCounts(countMap);
    setUnseenSwapSocietyIds(new Set(
      ((swapReqRes.data ?? []) as { metadata: { society_id?: string } }[])
        .map(r => r.metadata?.society_id)
        .filter((id): id is string => !!id)
    ));
    setSearchPool(search);
    setAdvisorPool(advisors);
    setLoading(false);
    // Keyed on the TOKEN, not the session object: with `[conference]` alone
    // this callback is built once against whatever session existed when the
    // conference resolved, and if auth had not landed the guard above returns
    // early with nothing left to re-trigger the effect. The session object is
    // the wrong dep — its identity changes on every auth event, which would
    // refetch the whole pool on each token refresh.
  }, [conference, accessToken]);

  // Started a microtask later so no state is set synchronously in the effect.
  useEffect(() => { void Promise.resolve().then(() => loadData()); }, [loadData]);

  // Live (owner, 21 Oct 2026): conference_allocations is not in Realtime, so a
  // leader allocating, unallocating or swapping inside their delegation reaches
  // this page through a quiet re-read every 10 s while the tab is visible and
  // on focus (useLiveRefresh). It reads the delegations and their members only
  // (never the search pools), swaps them in place with no loader, keeps what is
  // on screen when any read fails, stands down while a write, a drag, a
  // selection or a confirm is open, and drops itself when a write started
  // while it was reading. Its client is fetched at call time.
  const busyCountRef = useRef(0);
  const writeEpochRef = useRef(0);
  const loadingRef = useRef(loading);
  const holdRef = useRef(false);
  const liveHold = !!dragMemberId || !!selectedMemberId || !!swapConfirm || !!advisorTransferPicker;
  useEffect(() => {
    loadingRef.current = loading;
    holdRef.current = liveHold;
  }, [loading, liveHold]);

  const quietLoad = useCallback(async () => {
    if (!conference) return;
    const seq = ++loadSeqRef.current;
    const epoch = writeEpochRef.current;
    const supabase = await getFreshAuthedClient();
    if (!supabase || seq !== loadSeqRef.current) return;
    const [socRes, memberRes, swapReqRes, allSocietyAppsRes] = await Promise.all([
      supabase.from('societies')
        .select('id, name, spots_purchased, advisor_spots_purchased')
        .eq('conference_id', conference.id)
        .order('name', { ascending: true }),
      supabase.from('applications')
        .select(POOL_MEMBER_SELECT)
        .eq('conference_id', conference.id)
        .in('status', ['accepted', 'assigned'])
        .not('society_id', 'is', null),
      supabase.from('conference_requests')
        .select('metadata')
        .eq('conference_id', conference.id)
        .eq('kind', 'swap_request')
        .eq('seen_by_organizer', false),
      supabase.from('applications')
        .select('society_id')
        .eq('conference_id', conference.id)
        .neq('status', 'payment_pending') // Pay when they apply: not sent yet (prompt 8)
        .not('society_id', 'is', null),
    ]);
    if (seq !== loadSeqRef.current) return;
    if (epoch !== writeEpochRef.current || busyCountRef.current > 0) return;
    if (socRes.error || memberRes.error || swapReqRes.error || allSocietyAppsRes.error) return;
    const nextSocieties = (socRes.data ?? []) as unknown as Society[];
    const nextMembers = (memberRes.data ?? []) as unknown as PoolMember[];
    setSocieties(prev => keepIfSame(prev, nextSocieties));
    setMembers(prev => keepIfSame(prev, nextMembers));
    const countMap = new Map<string, number>();
    for (const row of (allSocietyAppsRes.data ?? []) as { society_id: string }[]) {
      countMap.set(row.society_id, (countMap.get(row.society_id) ?? 0) + 1);
    }
    setSocietyAppCounts(prev => (sameCounts(prev, countMap) ? prev : countMap));
    const unseen = new Set(
      ((swapReqRes.data ?? []) as { metadata: { society_id?: string } }[])
        .map(r => r.metadata?.society_id)
        .filter((id): id is string => !!id),
    );
    setUnseenSwapSocietyIds(prev => (prev.size === unseen.size && [...prev].every(id => unseen.has(id)) ? prev : unseen));
  }, [conference]);

  useLiveRefresh(quietLoad, {
    enabled: !!accessToken,
    paused: () => loadingRef.current || busyCountRef.current > 0 || holdRef.current || !!document.querySelector('[aria-modal="true"]'),
  });

  // Only swap_request rows are "new allocation swap activity" (21 Oct 2026):
  // leaders no longer write swap_notice rows, and old ones never count.
  // Opening a delegation marks its pending swap_request rows seen,
  // optimistic locally, fire-and-forget on the DB.
  function handleExpandSociety(societyId: string) {
    setExpandedId(societyId);
    if (!unseenSwapSocietyIds.has(societyId) || !session) return;
    setUnseenSwapSocietyIds(prev => { const next = new Set(prev); next.delete(societyId); return next; });
    const supabase = getAuthedClient(session.access_token);
    supabase
      .from('conference_requests')
      .update({ seen_by_organizer: true })
      .eq('conference_id', conference.id)
      .eq('kind', 'swap_request')
      .eq('seen_by_organizer', false)
      .eq('metadata->>society_id', societyId)
      .then();
  }

  const membersBySociety = useMemo(() => {
    const map = new Map<string, PoolMember[]>();
    for (const m of members) {
      if (!m.society_id) continue;
      if (!map.has(m.society_id)) map.set(m.society_id, []);
      map.get(m.society_id)!.push(m);
    }
    return map;
  }, [members]);

  const expandedSociety = societies.find(s => s.id === expandedId) ?? null;
  const expandedMembers = expandedId ? membersBySociety.get(expandedId) ?? [] : [];

  // ── Optimistic local patch helpers ─────────────────────────────────────────
  // Mutate exactly the affected rows; rollbacks restore the exact snapshots.

  // In-flight guard for this view's per-member mutations (swap, remove, not
  // attending, transfer, pledge); every handler below early-returns while
  // its own key is busy, and the relevant chip/button dims via busyIds.has(...).
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  function markBusy(id: string, busy: boolean) {
    // The live re-read stands down while a write runs and drops a read it overtook.
    if (busy) { busyCountRef.current += 1; writeEpochRef.current += 1; }
    else busyCountRef.current = Math.max(0, busyCountRef.current - 1);
    setBusyIds(prev => {
      const next = new Set(prev);
      if (busy) next.add(id); else next.delete(id);
      return next;
    });
  }

  function patchMember(id: string, patch: Partial<PoolMember>) {
    setMembers(prev => prev.map(m => (m.id === id ? { ...m, ...patch } : m)));
  }
  function restoreMember(snapshot: PoolMember) {
    setMembers(prev => prev.map(m => (m.id === snapshot.id ? snapshot : m)));
  }
  function patchSociety(id: string, patch: Partial<Society>) {
    setSocieties(prev => prev.map(s => (s.id === id ? { ...s, ...patch } : s)));
  }
  function restoreSociety(snapshot: Society) {
    setSocieties(prev => prev.map(s => (s.id === snapshot.id ? snapshot : s)));
  }

  async function handleTurnOnDefault(eventKey: string) {
    if (!session) return;
    const supabase = getAuthedClient(session.access_token);
    await turnOnDefaultEmail(supabase, conference.id, eventKey);
  }

  // Empty delegations (zero applications at any status, an import typo or
  // an advisor who never actually recruited) can be deleted outright, unlike
  // a populated one there's nothing to reassign.
  async function handleDeleteDelegation(society: Society) {
    if (!session || busyIds.has(society.id)) return;
    const { confirmed } = await confirm({
      title: `Delete ${society.name}?`,
      body: 'This delegation has no members at any stage. Deleting it cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!confirmed) return;

    const supabase = getAuthedClient(session.access_token);
    markBusy(society.id, true);
    const prevSocieties = societies;
    setSocieties(prev => prev.filter(s => s.id !== society.id));

    (async () => {
      const { error } = await supabase.from('societies').delete().eq('id', society.id);
      if (error) {
        setSocieties(prevSocieties);
        showFlash('err', `Could not delete ${society.name}.`);
      }
    })().finally(() => markBusy(society.id, false));
  }

  // ── Mutations ────────────────────────────────────────────────────────────

  async function handleAddToDelegation(app: SearchApp, society: Society) {
    if (!session || busyIds.has(app.id)) return;
    if (app.society_id && app.society_id !== society.id) {
      const fromName = app.societies?.name ?? 'their delegation';
      const { confirmed } = await confirm({
        title: `Move ${app.profiles?.display_name ?? app.invited_name ?? 'this delegate'}?`,
        body: `Move them from ${fromName} to ${society.name}?`,
        confirmLabel: 'Move',
      });
      if (!confirmed) return;
    }
    const supabase = getAuthedClient(session.access_token);
    markBusy(app.id, true);

    // Optimistic: the search result reflects the move immediately; the full
    // PoolMember row (payment, pledge, etc.) arrives via silent refetch.
    const prevSearchEntry = searchPool.find(a => a.id === app.id) ?? null;
    setSearchPool(prev => prev.map(a =>
      a.id === app.id ? { ...a, society_id: society.id, societies: { name: society.name } } : a
    ));
    setSearchQuery('');

    (async () => {
      // is_independent is a derived convenience kept in sync on every
      // mutation for read paths that haven't been ported, society_id IS
      // NULL is the actual source of truth, never read is_independent for logic.
      const { error } = await supabase.from('applications').update({ society_id: society.id, is_independent: false }).eq('id', app.id);
      if (error) {
        if (prevSearchEntry) setSearchPool(prev => prev.map(a => (a.id === app.id ? prevSearchEntry : a)));
        showFlash('err', `Could not add ${app.profiles?.display_name ?? 'this delegate'} to ${society.name}.`);
        return;
      }
      try {
        const result = await queueEventEmail(supabase, conference.id, 'added_to_delegation', [app.id]);
        notifyIfNeeded(result, pushDraftNotice);
      } catch {
        showFlash('err', 'Added, but the notification email could not be queued.');
      }
      loadData({ silent: true });
    })().catch(() => {
      if (prevSearchEntry) setSearchPool(prev => prev.map(a => (a.id === app.id ? prevSearchEntry : a)));
      showFlash('err', `Could not add ${app.profiles?.display_name ?? 'this delegate'} to ${society.name}.`);
    }).finally(() => markBusy(app.id, false));
  }

  async function handleMarkPledgeReceived(member: PoolMember, societyId: string) {
    if (!session || busyIds.has(member.id) || paymentsLive) return;
    // F21: fully idempotent, nothing left to do once the pledge is satisfied.
    if (pledgeSatisfied(member)) return;
    const { confirmed } = await confirm({
      title: 'Confirm These Spots as Paid?',
      body: 'Spots will be added to the delegation.',
      confirmLabel: 'Confirm',
    });
    if (!confirmed) return;
    const supabase = getAuthedClient(session.access_token);
    markBusy(member.id, true);

    // Optimistic: pledge shows COVERED, society spot count grows —
    // immediately. fillFreeSpots promotions land via silent refetch after
    // the writes.
    const memberSnapshot = members.find(m => m.id === member.id) ?? member;
    const societySnapshot = societies.find(s => s.id === societyId) ?? null;
    patchMember(member.id, { pledge_confirmed_at: new Date().toISOString() });
    if (societySnapshot) {
      patchSociety(societyId, { spots_purchased: societySnapshot.spots_purchased + (member.spots_pledged ?? 0) });
    }
    showFlash('ok', 'Spots marked received.');

    const rollback = () => {
      restoreMember(memberSnapshot);
      if (societySnapshot) restoreSociety(societySnapshot);
    };

    (async () => {
      let firstError: string | null = null;
      const note = (e: { message: string } | null) => { if (e && !firstError) firstError = e.message; };

      const { data: soc } = await supabase.from('societies').select('spots_purchased').eq('id', societyId).single();
      const current = (soc as { spots_purchased: number } | null)?.spots_purchased ?? 0;
      const { error } = await supabase.from('societies').update({ spots_purchased: current + (member.spots_pledged ?? 0) }).eq('id', societyId);
      note(error);

      const { error: confirmErr } = await supabase.from('applications').update({ pledge_confirmed_at: new Date().toISOString() }).eq('id', member.id);
      note(confirmErr);

      await fillFreeSpots(supabase, conference.id, societyId, 'delegate');

      if (firstError) {
        rollback();
        showFlash('err', 'Could not confirm these spots.');
        loadData({ silent: true }); // converge any partial writes
        return;
      }

      try {
        const headDelegateIds = members
          .filter(m => m.society_id === societyId && isHeadDelegate(m))
          .map(m => m.id);
        const pledgeRecipientIds = Array.from(new Set([member.id, ...headDelegateIds]));
        const result = await queueEventEmail(supabase, conference.id, 'pledge_received', pledgeRecipientIds);
        notifyIfNeeded(result, pushDraftNotice);
      } catch {
        showFlash('err', 'Spots confirmed, but the notification email could not be queued.');
      }

      loadData({ silent: true }); // brings in fillFreeSpots promotions
    })().catch(() => {
      rollback();
      showFlash('err', 'Could not confirm these spots.');
      loadData({ silent: true });
    }).finally(() => markBusy(member.id, false));
  }

  async function handleNotAttending(member: PoolMember) {
    if (!session || busyIds.has(member.id)) return;
    const name = member.profiles?.display_name ?? member.invited_name ?? 'this delegate';
    const hasAllocation = !!member.assigned_committee_id;
    const { confirmed } = await confirm({
      title: `Mark ${name} as Not Attending?`,
      body: hasAllocation
        ? 'Their delegation spot stays with the delegation. Their committee allocation will be removed.'
        : 'Their delegation spot stays with the delegation.',
      confirmLabel: 'Mark not attending',
      danger: true,
    });
    if (!confirmed) return;

    const supabase = getAuthedClient(session.access_token);
    markBusy(member.id, true);

    // Optimistic: exactly what markNotAttending writes for this row.
    const snapshot = members.find(m => m.id === member.id) ?? member;
    patchMember(member.id, {
      attending: false,
      assigned_committee_id: null,
      assigned_country_code: null,
      assigned_country_name: null,
      assigned_committee: null,
      status: member.status === 'assigned' ? 'accepted' : member.status,
    });

    (async () => {
      const result = await markNotAttending(supabase, conference.id, member, session.user.id);
      if (result.error) {
        restoreMember(snapshot);
        showFlash('err', `Could not mark ${name} as not attending.`);
        loadData({ silent: true });
        return;
      }
      notifyIfNeeded(result.result, pushDraftNotice);
      loadData({ silent: true });
    })().catch(() => {
      restoreMember(snapshot);
      showFlash('err', `Could not mark ${name} as not attending.`);
    }).finally(() => markBusy(member.id, false));
  }

  async function handleUndoNotAttending(member: PoolMember) {
    if (!session || busyIds.has(member.id)) return;
    const supabase = getAuthedClient(session.access_token);
    markBusy(member.id, true);

    // Optimistic: exactly what undoNotAttending writes for this row.
    const snapshot = members.find(m => m.id === member.id) ?? member;
    patchMember(member.id, { attending: true });

    (async () => {
      const result = await undoNotAttending(supabase, conference.id, member);
      if (result.error) {
        restoreMember(snapshot);
        showFlash('err', 'Could not restore attendance.');
        loadData({ silent: true });
        return;
      }
      notifyIfNeeded(result.result, pushDraftNotice);
      loadData({ silent: true });
    })().catch(() => {
      restoreMember(snapshot);
      showFlash('err', 'Could not restore attendance.');
    }).finally(() => markBusy(member.id, false));
  }

  async function handleRemove(member: PoolMember, societyName: string) {
    if (!session || busyIds.has(member.id)) return;
    const name = member.profiles?.display_name ?? member.invited_name ?? 'this delegate';
    const hasAllocation = !!member.assigned_committee_id;
    const selfFundedPaidSpot = member.payment_status === 'paid' && !!member.self_paid;
    const outcome = member.payment_status === 'waived'
      ? 'Their fee waiver is personal and stays with them.'
      : selfFundedPaidSpot
      ? 'Their paid spot was self-funded, so it leaves with them. They become a paid independent.'
      : member.payment_status === 'paid'
      ? "Their spot was covered by the delegation's purchased spots, so it stays behind. It will show as open."
      : 'They leave unpaid.';

    const { confirmed, checked } = await confirm({
      title: `Remove ${name} from ${societyName}?`,
      body: outcome,
      confirmLabel: 'Remove',
      danger: true,
      checkbox: hasAllocation ? { label: 'Keep their committee allocation', defaultChecked: true } : undefined,
    });
    if (!confirmed) return;

    const supabase = getAuthedClient(session.access_token);
    const keepAllocation = hasAllocation ? checked : false;
    markBusy(member.id, true);

    // Optimistic: mirror removeFromDelegation's writes for this row —
    // society_id -> null drops them out of this delegation's lists at once.
    const snapshot = members.find(m => m.id === member.id) ?? member;
    const societySnapshot = societies.find(s => s.id === member.society_id) ?? null;
    const memberPatch: Partial<PoolMember> = { society_id: null };
    if (member.payment_status === 'paid' && !member.self_paid) memberPatch.payment_status = 'unpaid';
    if (!keepAllocation) {
      memberPatch.assigned_committee_id = null;
      memberPatch.assigned_country_code = null;
      memberPatch.assigned_country_name = null;
      memberPatch.assigned_committee = null;
      if (member.status === 'assigned') memberPatch.status = 'accepted';
    }
    patchMember(member.id, memberPatch);
    const pool = poolForRole(member.role);
    if (selfFundedPaidSpot && pool && member.society_id && societySnapshot) {
      const col = POOL_SPOTS_COLUMN[pool];
      patchSociety(member.society_id, { [col]: Math.max(0, societySnapshot[col] - 1) });
    }
    showFlash('ok', `${name} removed from the delegation.`);

    const rollback = () => {
      restoreMember(snapshot);
      if (societySnapshot) restoreSociety(societySnapshot);
    };

    (async () => {
      const result = await removeFromDelegation(supabase, conference.id, member, keepAllocation, session.user.id);
      if (result.error) {
        rollback();
        showFlash('err', `Could not remove ${name} from the delegation.`);
        loadData({ silent: true });
        return;
      }
      notifyIfNeeded(result.result, pushDraftNotice);
      loadData({ silent: true });
    })().catch(() => {
      rollback();
      showFlash('err', `Could not remove ${name} from the delegation.`);
    }).finally(() => markBusy(member.id, false));
  }

  async function handleAdvisorTransfer(paidAdvisor: PoolMember, recipient: SearchApp) {
    setAdvisorTransferPicker(null);
    if (!session || busyIds.has(paidAdvisor.id) || busyIds.has(recipient.id)) return;
    const { confirmed } = await confirm({
      title: 'Transfer This Spot?',
      body: `Transfer ${paidAdvisor.profiles?.display_name ?? paidAdvisor.invited_name ?? 'this advisor'}'s paid spot to ${recipient.profiles?.display_name ?? recipient.invited_name ?? 'this advisor'}?`,
      confirmLabel: 'Transfer',
    });
    if (!confirmed) return;

    const supabase = getAuthedClient(session.access_token);
    markBusy(paidAdvisor.id, true);
    markBusy(recipient.id, true);

    // Optimistic: the outgoing advisor drops to unpaid at once; the recipient
    // (who may live outside this delegation's member list) turns paid if
    // they're local, otherwise the silent refetch brings them in.
    const outgoingSnapshot = members.find(m => m.id === paidAdvisor.id) ?? paidAdvisor;
    const incomingSnapshot = members.find(m => m.id === recipient.id) ?? null;
    patchMember(paidAdvisor.id, { payment_status: 'unpaid', self_paid: false });
    if (incomingSnapshot) patchMember(recipient.id, { payment_status: 'paid', self_paid: false });
    showFlash('ok', 'Advisor spot transferred.');

    const rollback = () => {
      restoreMember(outgoingSnapshot);
      if (incomingSnapshot) restoreMember(incomingSnapshot);
    };

    (async () => {
      // Advisors never hold committee allocations, so transfer=false always.
      const emailResult = await performSwap(supabase, conference.id, recipient, paidAdvisor, false, session.user.id);
      if (emailResult.error) {
        rollback();
        showFlash('err', 'Could not transfer this spot.');
        loadData({ silent: true });
        return;
      }
      notifyIfNeeded(emailResult.incoming, pushDraftNotice);
      notifyIfNeeded(emailResult.outgoing, pushDraftNotice);
      loadData({ silent: true });
    })().catch(() => {
      rollback();
      showFlash('err', 'Could not transfer this spot.');
    }).finally(() => { markBusy(paidAdvisor.id, false); markBusy(recipient.id, false); });
  }

  async function handleGiveOpenSpot(sourceId: string) {
    if (!session || busyIds.has(sourceId)) return;
    const supabase = getAuthedClient(session.access_token);
    markBusy(sourceId, true);

    // Optimistic: the delegate fills the open paid slot immediately.
    const snapshot = members.find(m => m.id === sourceId);
    patchMember(sourceId, { payment_status: 'paid', self_paid: false });
    showFlash('ok', 'Delegate marked paid.');

    (async () => {
      const { error } = await markApplicationPaid(supabase, sourceId);
      if (error) {
        if (snapshot) restoreMember(snapshot);
        showFlash('err', 'Could not mark this delegate paid.');
      }
    })().catch(() => {
      if (snapshot) restoreMember(snapshot);
      showFlash('err', 'Could not mark this delegate paid.');
    }).finally(() => markBusy(sourceId, false));
  }

  async function handleSwap(sourceId: string, targetId: string, transfer: boolean) {
    if (!session || busyIds.has(sourceId) || busyIds.has(targetId)) return;
    const supabase = getAuthedClient(session.access_token);
    const source = members.find(m => m.id === sourceId);
    const target = members.find(m => m.id === targetId);
    if (!source || !target) return;
    markBusy(sourceId, true);
    markBusy(targetId, true);

    // Optimistic: mirror performSwap's writes, payment flips both ways, and
    // the allocation moves only under the same guard the helper enforces.
    const sourceSnapshot = source;
    const targetSnapshot = target;
    const canTransferAllocation = transfer && !!target.assigned_committee_id && !source.assigned_committee_id;
    patchMember(source.id, {
      payment_status: 'paid',
      self_paid: false,
      ...(canTransferAllocation ? {
        status: 'assigned',
        assigned_committee_id: target.assigned_committee_id,
        assigned_country_code: target.assigned_country_code,
        assigned_country_name: target.assigned_country_name,
        assigned_committee: target.assigned_committee,
      } : {}),
    });
    patchMember(target.id, {
      payment_status: 'unpaid',
      self_paid: false,
      ...(canTransferAllocation ? {
        status: 'accepted',
        assigned_committee_id: null,
        assigned_country_code: null,
        assigned_country_name: null,
        assigned_committee: null,
      } : {}),
    });
    setSwapConfirm(null);
    showFlash('ok', 'Delegates switched.');

    const rollback = () => {
      restoreMember(sourceSnapshot);
      restoreMember(targetSnapshot);
    };

    (async () => {
      const emailResult = await performSwap(supabase, conference.id, source, target, transfer, session.user.id);
      if (emailResult.error) {
        rollback();
        showFlash('err', 'Could not switch these delegates.');
        loadData({ silent: true });
        return;
      }
      notifyIfNeeded(emailResult.incoming, pushDraftNotice);
      notifyIfNeeded(emailResult.outgoing, pushDraftNotice);
      loadData({ silent: true });
    })().catch(() => {
      rollback();
      showFlash('err', 'Could not switch these delegates.');
    }).finally(() => { markBusy(sourceId, false); markBusy(targetId, false); });
  }

  // ── Drop / click-target dispatch ──────────────────────────────────────────

  function interactWithPaidSlot(target: PoolMember, draggedId?: string) {
    const sourceId = draggedId || selectedMemberId;
    setDropTargetKey(null);
    setDragMemberId(null);
    if (!sourceId || sourceId === target.id) { setSelectedMemberId(null); return; }
    setSelectedMemberId(null);
    setSwapConfirm({ sourceId, targetId: target.id });
  }

  async function interactWithOpenSlot(draggedId?: string) {
    const sourceId = draggedId || selectedMemberId;
    setDropTargetKey(null);
    setDragMemberId(null);
    setSelectedMemberId(null);
    if (!sourceId) return;
    const source = members.find(m => m.id === sourceId);
    const { confirmed } = await confirm({
      title: 'Give This Open Paid Spot?',
      body: `Give this open paid spot to ${source?.profiles?.display_name ?? source?.invited_name ?? 'this delegate'}?`,
      confirmLabel: 'Give spot',
    });
    if (confirmed) handleGiveOpenSpot(sourceId);
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: NEU.forest, borderTopColor: 'transparent' }} />
      </div>
    );
  }

  // ── Card grid (default view) ──────────────────────────────────────────────

  if (!expandedSociety) {
    return (
      <div>
        <DraftNoticeList notices={draftNotices} conferenceSlug={conference.slug} onDismiss={dismissDraftNotice} onTurnOn={handleTurnOnDefault} />
        <p className="text-xs font-bold tracking-widest mb-1" style={{ color: NEU.deepGold, fontFamily: MONO }}>DELEGATIONS</p>
        <p className="text-sm mb-5" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
          Groups brought by a faculty advisor or head delegate. Click a delegation to manage its members, payments and spots.
        </p>
        {societies.length === 0 ? (
          <p className="text-sm" style={{ color: NEU.muted, fontFamily: OUTFIT }}>No delegations yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {societies.map(s => (
              <DelegationCard
                key={s.id}
                society={s}
                members={membersBySociety.get(s.id) ?? []}
                hasUnseenSwap={unseenSwapSocietyIds.has(s.id)}
                isEmpty={(societyAppCounts.get(s.id) ?? 0) === 0}
                onClick={() => handleExpandSociety(s.id)}
                onDelete={() => handleDeleteDelegation(s)}
                onPopupClosed={() => { void loadData({ silent: true }); }}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── Expanded delegation view ──────────────────────────────────────────────

  const society = expandedSociety;
  const advisors = [...expandedMembers.filter(m => m.role === 'faculty-advisor')]
    .sort(byAppliedAt);
  const advisorPaidCount = advisors.filter(a => a.attending && a.payment_status === 'paid').length;
  const delegatePool = expandedMembers.filter(m => m.role === 'delegate' || m.role === 'head-delegate');
  // Head delegates keep counting toward every fill/accounting figure below, but
  // their own row is their home in the UI (F17), pulled out of the generic lists.
  const headDelegates = [...delegatePool.filter(isHeadDelegate)]
    .sort(byAppliedAt);
  const nonHDPool = delegatePool.filter(m => !isHeadDelegate(m));
  const paidAttending = [...delegatePool.filter(m => m.attending && m.payment_status === 'paid')]
    .sort(byAppliedAt);
  const unpaidAttending = [...nonHDPool.filter(m => m.attending && m.payment_status === 'unpaid')]
    .sort(byAppliedAt);
  const waivedMembers = [...nonHDPool.filter(m => m.payment_status === 'waived')]
    .sort(byAppliedAt);
  const notAttendingMembers = [...nonHDPool.filter(m => !m.attending && m.payment_status !== 'waived')]
    .sort(byAppliedAt);
  const pledgingMembers = expandedMembers.filter(m => m.pledge_type);
  const openCount = Math.max(0, society.spots_purchased - paidAttending.length);

  const searchResults = searchQuery.trim()
    ? searchPool
        .filter(a => a.society_id !== society.id)
        .filter(a => (a.profiles?.display_name ?? a.invited_name ?? '').toLowerCase().includes(searchQuery.trim().toLowerCase()))
        .slice(0, 6)
    : [];

  const swapSource = swapConfirm ? members.find(m => m.id === swapConfirm.sourceId) ?? null : null;
  const swapTarget = swapConfirm ? members.find(m => m.id === swapConfirm.targetId) ?? null : null;

  return (
    <div>
      <DraftNoticeList notices={draftNotices} conferenceSlug={conference.slug} onDismiss={dismissDraftNotice} onTurnOn={handleTurnOnDefault} />
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => { setExpandedId(null); setSelectedMemberId(null); setSearchQuery(''); }}
          className="flex items-center gap-1 rounded-full py-2 px-4 text-xs font-bold focus:outline-none flex-shrink-0"
          style={{ border: 'none', color: NEU.ink, backgroundColor: NEU.surface, boxShadow: NEU.outSm, fontFamily: OUTFIT, letterSpacing: 0 }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.boxShadow = NEU.outSmHover; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = NEU.outSm; }}
        >
          <ChevronLeft size={14} /> Back
        </button>
        {/* Multi-person glyph marks this as a delegation. */}
        <NeuIconDisc gradient={NEU_GRADIENTS.forest} icon={Users} size={34} />
        <h2 className="font-black text-xl [overflow-wrap:anywhere]" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
          <DelegationPopupLink societyId={society.id} onClosed={() => { void loadData({ silent: true }); }}>{society.name}</DelegationPopupLink>
        </h2>
      </div>

      {/* Advisors (F18) */}
      {advisors.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2">
            <SectionLabel>ADVISORS</SectionLabel>
            <span style={{ fontSize: 11, color: '#9A8A78', fontFamily: MONO, letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums' }}>
              {advisorPaidCount}/{society.advisor_spots_purchased} SPOTS
            </span>
          </div>
          <div className="mt-2">
            {advisors.map(a => {
              if (a.payment_status === 'waived') {
                return <WaivedChip key={a.id} member={a} onRemove={() => handleRemove(a, society.name)} />;
              }
              if (!a.attending) {
                return (
                  <NotAttendingChip
                    key={a.id}
                    member={a}
                    onUndo={() => handleUndoNotAttending(a)}
                    onRemove={() => handleRemove(a, society.name)}
                  />
                );
              }
              const paid = a.payment_status === 'paid';
              const name = a.profiles?.display_name ?? a.invited_name ?? 'Unknown';
              return (
                <div
                  key={a.id}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 mb-1.5"
                  style={{ backgroundColor: paid ? '#1B3828' : '#FAF8F3', border: `1.5px solid ${paid ? '#1B3828' : '#DDD4C0'}` }}
                >
                  {/* Advisor row: plain <div>, TRANSFER/NOT ATTENDING/REMOVE are siblings. */}
                  <PersonAvatar name={name} url={a.profiles?.avatar_url ?? null} userId={a.user_id} />
                  <span className="flex-1 min-w-0" style={{ fontFamily: OUTFIT }}>
                    <StackedName name={name} size={14} weight={700} color={paid ? '#EED98A' : '#1C1410'} restColor={paid ? 'rgba(238,217,138,0.78)' : '#5A4E42'} />
                  </span>
                  {/* The word reads the invoices (moneyState), never payment_status (owner, 15 Nov 2026). */}
                  <MoneyMark state={moneyState(money.get(a.id))} color={paid ? '#EED98A' : undefined} size={12} />
                  <div className="flex items-center gap-2.5 flex-shrink-0">
                    {paid && (
                      <button
                        onClick={() => setAdvisorTransferPicker(a)}
                        className="focus:outline-none"
                        style={{ fontSize: 10, fontWeight: 700, color: '#EED98A', fontFamily: MONO, letterSpacing: 0, opacity: 0.85 }}
                      >
                        Transfer spot
                      </button>
                    )}
                    <button
                      onClick={() => handleNotAttending(a)}
                      className="focus:outline-none"
                      style={{ fontSize: 10, fontWeight: 700, color: paid ? '#EED98A' : '#9A8A78', fontFamily: MONO, letterSpacing: 0, opacity: paid ? 0.85 : 1 }}
                    >
                      Not attending
                    </button>
                    <button
                      onClick={() => handleRemove(a, society.name)}
                      className="focus:outline-none"
                      style={{ fontSize: 10, fontWeight: 700, color: paid ? '#EED98A' : '#9A8A78', fontFamily: MONO, letterSpacing: 0, opacity: paid ? 0.85 : 1 }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Head delegates (F17), full delegate-pool members, own row */}
      {headDelegates.length > 0 && (
        <div className="mb-6">
          <SectionLabel>HEAD DELEGATES</SectionLabel>
          <div className="mt-2">
            {headDelegates.map(m => {
              if (m.payment_status === 'waived') {
                return <WaivedChip key={m.id} member={m} onRemove={() => handleRemove(m, society.name)} />;
              }
              if (!m.attending) {
                return (
                  <NotAttendingChip
                    key={m.id}
                    member={m}
                    onUndo={() => handleUndoNotAttending(m)}
                    onRemove={() => handleRemove(m, society.name)}
                  />
                );
              }
              if (m.payment_status === 'unpaid') {
                return (
                  <DraggableChip
                    key={m.id}
                    dataId={m.id}
                    name={m.profiles?.display_name ?? m.invited_name ?? 'Unknown'}
                    avatarUrl={m.profiles?.avatar_url ?? null}
                    subtitle="Head delegate"
                    selected={selectedMemberId === m.id}
                    onSelect={() => setSelectedMemberId(prev => (prev === m.id ? null : m.id))}
                    onNotAttending={() => handleNotAttending(m)}
                    onRemove={() => handleRemove(m, society.name)}
                    onDragStart={() => setDragMemberId(m.id)}
                    onDragEnd={() => { setDragMemberId(null); setDropTargetKey(null); }}
                  />
                );
              }
              // Paid, this card is informational; the actual paid slot they
              // occupy is the tagged HD entry in the right-hand ledger below.
              const name = m.profiles?.display_name ?? m.invited_name ?? 'Unknown';
              return (
                <div
                  key={m.id}
                  className="flex items-center gap-2 rounded-xl px-3 py-2.5 mb-1.5"
                  style={{ backgroundColor: '#1B3828', border: '1.5px solid #1B3828' }}
                >
                  {/* Head-delegate card: plain <div>, action buttons are siblings. */}
                  <PersonAvatar name={name} url={m.profiles?.avatar_url ?? null} userId={m.user_id} />
                  <div className="flex-1 min-w-0">
                    <div style={{ fontFamily: OUTFIT }}><StackedName name={name} size={14} weight={700} color="#EED98A" restColor="rgba(238,217,138,0.78)" /></div>
                    {m.assigned_committee_id && (
                      <p className="text-xs [overflow-wrap:anywhere]" title={m.assigned_committee?.name ?? undefined} style={{ color: 'rgba(238,217,138,0.7)', fontFamily: OUTFIT }}>
                        {committeeShortName(m.assigned_committee)}, {m.assigned_country_name}
                      </p>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1" style={{ fontSize: 12, fontWeight: 700, color: '#EED98A', fontFamily: OUTFIT, flexShrink: 0 }}>
                    <CheckCircle2 size={14} strokeWidth={2.4} aria-hidden="true" />
                    Paid
                  </span>
                  <div className="flex items-center gap-2.5 flex-shrink-0">
                    <button
                      onClick={() => handleNotAttending(m)}
                      className="focus:outline-none"
                      style={{ fontSize: 10, fontWeight: 700, color: '#EED98A', fontFamily: MONO, letterSpacing: 0, opacity: 0.85 }}
                    >
                      Not attending
                    </button>
                    <button
                      onClick={() => handleRemove(m, society.name)}
                      className="focus:outline-none"
                      style={{ fontSize: 10, fontWeight: 700, color: '#EED98A', fontFamily: MONO, letterSpacing: 0, opacity: 0.85 }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Pledges */}
      {pledgingMembers.length > 0 && (
        <NeuCard className="mb-6" style={{ padding: 16 }}>
          <SectionLabel>EXPECTED SIZE</SectionLabel>
          <div className="flex flex-col gap-2 mt-2.5">
            {pledgingMembers.map(m => (
              <div key={m.id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Pledge row: plain <div>, MARK RECEIVED is a sibling button. */}
                  <PersonAvatar name={m.profiles?.display_name ?? m.invited_name ?? 'Unknown'} url={m.profiles?.avatar_url ?? null} size={26} userId={m.user_id} />
                  <p className="text-sm min-w-0 [overflow-wrap:anywhere]" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
                    <span style={{ fontWeight: 700 }}>{m.profiles?.display_name ?? m.invited_name ?? 'Unknown'}</span>: {pledgeText(m)}
                  </p>
                </div>
                {pledgeSatisfied(m) ? (
                  <span className="flex items-center gap-1 flex-shrink-0" style={{ fontSize: 11, fontWeight: 800, color: NEU.green, fontFamily: MONO }}>
                    <Check size={13} /> COVERED
                  </span>
                ) : (
                  <span title={paymentsLive ? 'Payments are handled automatically via checkout' : undefined}>
                    <NeuButton
                      onClick={() => handleMarkPledgeReceived(m, society.id)}
                      disabled={paymentsLive}
                      gradient={NEU_GRADIENTS.green}
                      style={{ padding: '7px 14px', fontSize: 10.5, letterSpacing: 0 }}
                    >
                      Mark received
                    </NeuButton>
                  </span>
                )}
              </div>
            ))}
          </div>
        </NeuCard>
      )}

      {/* Two-column body, delegate pool only */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT */}
        <div>
          <SectionLabel>ADD DELEGATE</SectionLabel>
          <NeuInset className="flex items-center gap-2 px-3.5 py-2.5 mt-2 mb-2" style={{ borderRadius: 999 }}>
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search all applicants..."
              className="flex-1 text-sm outline-none"
              style={{ backgroundColor: 'transparent', color: NEU.ink, fontFamily: OUTFIT }}
            />
          </NeuInset>
          {searchResults.length > 0 && (
            <div className="flex flex-col gap-1.5 mb-4">
              {searchResults.map(a => (
                <NeuInset key={a.id} small className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* Cross-conference search result: static NeuInset row, ADD is a
                        sibling button. This row is NOT the drag source — the draggable
                        chip below is — so a plain link is safe here. */}
                    <PersonAvatar name={a.profiles?.display_name ?? a.invited_name ?? 'Unknown'} url={a.profiles?.avatar_url ?? null} size={30} userId={a.user_id} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold [overflow-wrap:anywhere]" style={{ color: NEU.ink, fontFamily: OUTFIT }}>{a.profiles?.display_name ?? a.invited_name ?? 'Unknown'}</p>
                      <p className="text-xs [overflow-wrap:anywhere]" style={{ color: NEU.muted, fontFamily: OUTFIT }}>{a.societies?.name ?? 'Independent'}</p>
                    </div>
                  </div>
                  <NeuButton onClick={() => handleAddToDelegation(a, society)} style={{ padding: '7px 16px', fontSize: 10.5, letterSpacing: 0 }}>Add</NeuButton>
                </NeuInset>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 mt-5">
            <SectionLabel>UNPAID ({unpaidAttending.length})</SectionLabel>
            <span style={{ fontSize: 10, color: '#9A8A78', fontFamily: MONO, letterSpacing: '0.04em', marginLeft: 'auto' }}>
              DRAG OR CLICK, THEN CLICK A SPOT
            </span>
          </div>
          <div className="mt-2">
            {unpaidAttending.length === 0 ? (
              <p className="text-xs py-2" style={{ color: '#9A8A78', fontFamily: OUTFIT }}>No unpaid delegates.</p>
            ) : (
              unpaidAttending.map(m => (
                <DraggableChip
                  key={m.id}
                  dataId={m.id}
                  name={m.profiles?.display_name ?? m.invited_name ?? 'Unknown'}
                  avatarUrl={m.profiles?.avatar_url ?? null}
                  selected={selectedMemberId === m.id}
                  onSelect={() => setSelectedMemberId(prev => (prev === m.id ? null : m.id))}
                  onNotAttending={() => handleNotAttending(m)}
                  onRemove={() => handleRemove(m, society.name)}
                  onDragStart={() => setDragMemberId(m.id)}
                  onDragEnd={() => { setDragMemberId(null); setDropTargetKey(null); }}
                />
              ))
            )}
          </div>

          {waivedMembers.length > 0 && (
            <>
              <SectionLabel>WAIVED</SectionLabel>
              <div className="mt-2">
                {waivedMembers.map(m => (
                  <WaivedChip key={m.id} member={m} onRemove={() => handleRemove(m, society.name)} />
                ))}
              </div>
            </>
          )}

          {notAttendingMembers.length > 0 && (
            <div className="mt-5">
              <SectionLabel>NOT ATTENDING</SectionLabel>
              <div className="mt-2">
                {notAttendingMembers.map(m => (
                  <NotAttendingChip
                    key={m.id}
                    member={m}
                    onUndo={() => handleUndoNotAttending(m)}
                    onRemove={() => handleRemove(m, society.name)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT */}
        <div>
          <SectionLabel>PAID SPOTS ({paidAttending.length}/{society.spots_purchased})</SectionLabel>
          <div className="mt-2">
            {paidAttending.map(m => (
              <PaidSlotChip
                key={m.id}
                member={m}
                hdTag={isHeadDelegate(m)}
                isDropTarget={dropTargetKey === `paid-${m.id}`}
                clickable={selectedMemberId !== null}
                onDragOver={() => { if (dragMemberId) setDropTargetKey(`paid-${m.id}`); }}
                onDragLeave={() => setDropTargetKey(prev => (prev === `paid-${m.id}` ? null : prev))}
                onDrop={sourceId => interactWithPaidSlot(m, sourceId)}
                onClickTarget={() => interactWithPaidSlot(m)}
                onNotAttending={() => handleNotAttending(m)}
                onRemove={() => handleRemove(m, society.name)}
              />
            ))}
            {Array.from({ length: openCount }).map((_, i) => (
              <OpenSlot
                key={`open-${i}`}
                isDropTarget={dropTargetKey === `open-${i}`}
                clickable={selectedMemberId !== null}
                onDragOver={() => { if (dragMemberId) setDropTargetKey(`open-${i}`); }}
                onDragLeave={() => setDropTargetKey(prev => (prev === `open-${i}` ? null : prev))}
                onDrop={sourceId => interactWithOpenSlot(sourceId)}
                onClickTarget={() => interactWithOpenSlot()}
              />
            ))}
            {paidAttending.length === 0 && openCount === 0 && (
              <p className="text-xs py-2" style={{ color: '#9A8A78', fontFamily: OUTFIT }}>No paid spots purchased yet.</p>
            )}
          </div>
        </div>
      </div>

      {swapConfirm && swapSource && swapTarget && (
        <SwapConfirmModal
          source={swapSource}
          target={swapTarget}
          onCancel={() => setSwapConfirm(null)}
          onConfirm={transfer => handleSwap(swapConfirm.sourceId, swapConfirm.targetId, transfer)}
        />
      )}

      {advisorTransferPicker && (
        <AdvisorTransferModal
          advisor={advisorTransferPicker}
          pool={advisorPool}
          onClose={() => setAdvisorTransferPicker(null)}
          onPick={recipient => handleAdvisorTransfer(advisorTransferPicker, recipient)}
        />
      )}

      {confirmModal}
    </div>
  );
}

function sameCounts(a: Map<string, number>, b: Map<string, number>): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v) return false;
  return true;
}
