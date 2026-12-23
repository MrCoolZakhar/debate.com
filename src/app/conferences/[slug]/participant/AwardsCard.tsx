'use client';

// The chair's awards for one committee, mounted per committee in the chair's
// Awards tab (prompt 134, from 7 days before the conference starts). Under the
// state and the deadline: one big card per award (Peter, 23 Dec 2026), pressed
// to pick a delegation and saved straight away, with the strongest candidates
// from the record suggested under each open one (never picked by themselves);
// then Committee Scores and the Decision Guide, both closed. Nothing here is visible to
// delegates: the RLS on conference_awards only exposes published rows.

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { ChevronDown, ChevronUp, Clock, Send, Undo2, Lock, Megaphone, ExternalLink, Check } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { notifyErr } from '@/lib/appNotify';
import { FlagImg } from '@/components/FlagImg';
import { CircleFlag } from '@/components/CircleFlag';
import CrispButton from '@/components/CrispButton';
import PopupCard, { POPUP_INNER_RADIUS } from '@/components/PopupCard';
import Loader from '@/components/Loader';
import { getCountryByName } from '@/lib/countries';
import { supabase as anonSupabase } from '@/lib/supabase';
import { loadSlotArtIndex, artFromIndex, slotArtKey, type SlotArtIndex } from '@/lib/slotGroups';
import {
  getAwardsConfig, configForCommittee, awardsOfferedFor, committeeSlots, chairDeadline, slateState, chairCanEdit, slateCompleteness,
  suggestCandidates, rankByHeadline, plainSpeakingTime,
  type AwardCandidate, type AwardTypeConfig, type ConferenceAwardRow, type PaperEvidence, type SlateState, type SlateStamps,
} from '@/lib/awards';
import {
  loadCommitteeAwards, createNomination, updateNomination, deleteNomination, submitSlate, withdrawSlate,
} from '@/lib/awardsService';
import { loadConferenceScoreboard, formatSpeakingTime, type ScoreboardDelegateRow } from '@/lib/conferenceScoreboard';
import { SectionCard, OUTFIT } from './shared';
import { CARD_TITLE_STYLE, INK, INK_SOFT, committeeShort, useDashStacked } from './dashboardKit';

// ── Props ────────────────────────────────────────────────────────────────────

export interface AwardsCardCommittee {
  id: string;
  name: string;
  abbreviation?: string | null;
  session_id: string | null;
  awards_submitted_at: string | null;
  awards_approved_at: string | null;
  awards_return_note: string | null;
}

export interface AwardsCardConference {
  awards_config: unknown;
  awards_published_at: string | null;
  end_date: string | null;
}

export interface AwardsCardAllocation {
  id: string;
  country_code: string;
  country_name: string;
  user_id: string | null;
  display_name: string | null;
  invited_name: string | null;
}

// ── Small helpers ────────────────────────────────────────────────────────────

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]';
const PICK_HEADING: React.CSSProperties = { fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: INK };
/** The page's main button wears the conference's colours. */
const CONF_BUTTON: React.CSSProperties = { backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)' };

const PAPER_STYLES: Record<string, { bg: string; color: string }> = {
  submitted: { bg: 'color-mix(in srgb, var(--gv-accent-light) 20%, transparent)', color: '#B8844A' },
  reviewed: { bg: 'rgba(154,138,120,0.15)', color: '#6E5F4E' },
  approved: { bg: 'color-mix(in srgb, var(--gv-main-light) 12%, transparent)', color: 'var(--gv-main-light)' },
  rejected: { bg: 'rgba(139,32,32,0.1)', color: '#8B2020' },
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDeadline(d: Date): string {
  const h = d.getHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${h12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

function countdown(deadline: Date, now: number): { label: string; past: boolean } {
  const ms = deadline.getTime() - now;
  if (ms <= 0) return { label: 'past the deadline', past: true };
  const hours = Math.floor(ms / 3_600_000);
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  if (days >= 1) return { label: `${days} day${days === 1 ? '' : 's'} ${remHours} hour${remHours === 1 ? '' : 's'} left`, past: false };
  if (hours >= 1) return { label: `${hours} hour${hours === 1 ? '' : 's'} left`, past: false };
  const mins = Math.max(1, Math.floor(ms / 60_000));
  return { label: `${mins} minute${mins === 1 ? '' : 's'} left`, past: false };
}

/** One option per delegation: a double delegation collapses its two seats into one entry. */
interface DelegationOption {
  code: string;
  name: string;
  recipientName: string | null;
  userId: string | null;
  allocationId: string | null;
}

function buildDelegations(allocations: AwardsCardAllocation[]): DelegationOption[] {
  const byCode = new Map<string, DelegationOption & { names: string[] }>();
  for (const a of allocations) {
    const name = a.display_name ?? a.invited_name ?? null;
    const cur = byCode.get(a.country_code);
    if (!cur) {
      byCode.set(a.country_code, {
        code: a.country_code, name: a.country_name, recipientName: null,
        userId: a.user_id, allocationId: a.id, names: name ? [name] : [],
      });
    } else {
      if (name) cur.names.push(name);
      if (!cur.userId && a.user_id) { cur.userId = a.user_id; cur.allocationId = a.id; }
    }
  }
  return [...byCode.values()]
    .map(({ names, ...d }) => ({ ...d, recipientName: names.length ? names.join(' & ') : null }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const STATE_COPY: Record<SlateState, string> = {
  off: '',
  open: "Decide your committee's awards.",
  returned: 'The secretariat returned your Awards Selection.',
  submitted: 'Submitted to the secretariat. You can withdraw until it is approved.',
  approved: 'Approved by the secretariat. Locked.',
  published: 'Announced.',
};

const GUIDE_DIMENSIONS: { name: string; text: string }[] = [
  { name: 'Knowledge', text: 'research depth and fidelity to country policy' },
  { name: 'Diplomacy', text: 'bloc-building, compromise, bringing others in' },
  { name: 'Procedure', text: 'motions, points and the rules used to move the room' },
  { name: 'Contribution', text: 'drafting, amendments, leadership on paper' },
  { name: 'Consistency', text: 'the whole conference, not one speech' },
];

// ── Component ────────────────────────────────────────────────────────────────

export default function AwardsCard({ conferenceId, conferenceSlug, committee, conference, allocations, papers, conferenceStarted = true }: {
  conferenceId: string;
  conferenceSlug: string;
  committee: AwardsCardCommittee;
  conference: AwardsCardConference;
  allocations: AwardsCardAllocation[];
  papers: PaperEvidence[];
  /** The conference has started (its timezone): until then Committee Scores
   *  shows only a line (prompt 134). */
  conferenceStarted?: boolean;
}) {
  const { user, session } = useAuth();
  const stacked = useDashStacked();
  // The conference's awards as THIS committee sees them: its own set when the
  // conference gives awards per committee, else the shared set (11 Oct 2026).
  const conferenceConfig = useMemo(() => getAwardsConfig(conference.awards_config), [conference.awards_config]);
  const config = useMemo(() => configForCommittee(conferenceConfig, committee.id), [conferenceConfig, committee.id]);
  // Loads run while awards are offered here, or to show a published ceremony.
  const awardsActive = !!conference.awards_published_at || awardsOfferedFor(conferenceConfig, committee.id);
  const slots = useMemo(() => committeeSlots(config), [config]);
  const delegations = useMemo(() => buildDelegations(allocations), [allocations]);

  // Custom seat / group crests for this committee (`src/lib/slotGroups.ts`),
  // one read per committee, drawn in place of the flag wherever a seat shows.
  const [seatArt, setSeatArt] = useState<SlotArtIndex>(() => new Map());
  const accessToken = session?.access_token ?? null;
  useEffect(() => {
    let cancelled = false;
    const client = accessToken ? getAuthedClient(accessToken) : anonSupabase;
    loadSlotArtIndex(client, [committee.id])
      .then(index => { if (!cancelled) setSeatArt(index); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [committee.id, accessToken]);
  const seatLogoFor = useCallback((code: string | null | undefined): string | null => {
    if (!code) return null;
    const art = artFromIndex(seatArt.get(slotArtKey(committee.id, code)), code);
    return art.kind === 'logo' ? art.url : null;
  }, [seatArt, committee.id]);

  // Slate stamps: the committee row's values, overridden locally after a
  // submit / withdraw so the card flips state without a refetch. The
  // override is cleared whenever the parent hands us fresh stamps, so a
  // secretariat return or approval that arrives on a refetch wins again.
  const baseStamps: SlateStamps = {
    awards_submitted_at: committee.awards_submitted_at,
    awards_approved_at: committee.awards_approved_at,
    awards_return_note: committee.awards_return_note,
  };
  const [stampOverride, setStampOverride] = useState<{ base: SlateStamps; patch: Partial<SlateStamps> } | null>(null);
  const overrideLive = !!stampOverride
    && stampOverride.base.awards_submitted_at === baseStamps.awards_submitted_at
    && stampOverride.base.awards_approved_at === baseStamps.awards_approved_at
    && stampOverride.base.awards_return_note === baseStamps.awards_return_note;
  const stamps: SlateStamps = { ...baseStamps, ...(overrideLive ? stampOverride.patch : {}) };

  const state = slateState(stamps, conference.awards_published_at, config);
  const editable = chairCanEdit(state);

  // Nominations
  const [rows, setRows] = useState<ConferenceAwardRow[]>([]);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [error, setError] = useState('');
  const [picker, setPicker] = useState<{ slotKey: string; index: number } | null>(null);
  const [busySlots, setBusySlots] = useState<Set<string>>(new Set());
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  // Evidence: null until the scoreboard answers. A committee with no
  // session has no record at all, so it is never "loading".
  const [evidence, setEvidence] = useState<ScoreboardDelegateRow[] | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const hasSession = !!committee.session_id;
  const evidenceLoading = hasSession && evidence === null;

  // Guidance, collapsed state remembered per committee. Read once, lazily:
  // the card only mounts client-side after the roster has loaded.
  const guideKey = `awards-guide-${committee.id}`;
  const [guideOpen, setGuideOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try { return localStorage.getItem(guideKey) === 'open'; } catch { return false; }
  });
  function toggleGuide() {
    setGuideOpen(prev => {
      const next = !prev;
      try { localStorage.setItem(guideKey, next ? 'open' : 'closed'); } catch { /* ignore */ }
      return next;
    });
  }

  // Rationale drafts keyed by nomination id (saved on blur)
  const drafts = useRef<Record<string, string>>({});
  // Sequence for optimistic temp ids, so a fresh row never collides
  const tempSeq = useRef(0);

  // Deadline clock, ticking once a minute
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const deadline = useMemo(() => chairDeadline(config, conference.end_date), [config, conference.end_date]);

  // Loads
  useEffect(() => {
    if (!session || !awardsActive) return;
    let cancelled = false;
    (async () => {
      const supabase = getAuthedClient(session.access_token);
      const data = await loadCommitteeAwards(supabase, committee.id);
      if (cancelled) return;
      setRows(data);
      setRowsLoading(false);
    })();
    return () => { cancelled = true; };
  }, [session, committee.id, awardsActive]);

  useEffect(() => {
    if (!session || !awardsActive || !hasSession || evidence !== null) return;
    let cancelled = false;
    (async () => {
      const supabase = getAuthedClient(session.access_token);
      try {
        const board = await loadConferenceScoreboard(supabase, conferenceId, [committee.id]);
        if (cancelled) return;
        setEvidence(board.rows.filter(r => !r.isObserver));
      } catch {
        if (cancelled) return;
        setEvidence([]);
        notifyErr('Could not load the committee scores. Refresh to try again.', 'awards-evidence');
      }
    })();
    return () => { cancelled = true; };
  }, [session, awardsActive, hasSession, evidence, conferenceId, committee.id]);

  // Country name (session) → allocation code, for paper pills and suggestions
  const codeByName = useMemo(() => {
    const map: Record<string, string> = {};
    for (const d of delegations) map[d.name] = d.code;
    return map;
  }, [delegations]);
  const codeFor = useCallback((countryName: string): string | null => {
    const direct = codeByName[countryName];
    if (direct) return direct;
    const lower = countryName.toLowerCase();
    const loose = delegations.find(d => d.name.toLowerCase() === lower);
    if (loose) return loose.code;
    return getCountryByName(countryName)?.code ?? null;
  }, [codeByName, delegations]);
  const sortedEvidence = useMemo(() => {
    if (!evidence) return [];
    return [...evidence].sort((a, b) => b.headline - a.headline || b.speakingSeconds - a.speakingSeconds || a.country.localeCompare(b.country));
  }, [evidence]);
  const ranks = useMemo(() => (evidence ? rankByHeadline(evidence) : new Map<string, number>()), [evidence]);
  const paperByCode = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of papers) m.set(p.country_code, p.status);
    return m;
  }, [papers]);

  // Each allocation's record, once the conference has started: before that every score is noise.
  const recordByCode = useMemo(() => {
    const m = new Map<string, ScoreboardDelegateRow>();
    if (!conferenceStarted) return m;
    for (const r of evidence ?? []) {
      const code = codeFor(r.country);
      if (code) m.set(code, r);
    }
    return m;
  }, [evidence, codeFor, conferenceStarted]);
  const heldBy = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const r of rows) {
      if (r.country_code) m.set(r.country_code, [...(m.get(r.country_code) ?? []), r.award_label]);
    }
    return m;
  }, [rows]);
  /** Shown to the chair only: nothing is saved until one is pressed. */
  function suggestionsFor(slot: AwardTypeConfig): AwardCandidate[] {
    if (!conferenceStarted || !evidence) return [];
    return suggestCandidates({
      slot, slots, rows: evidence, papers, picked: rows,
      codeFor: name => {
        const code = codeFor(name);
        return code && delegations.some(d => d.code === code) ? code : null;
      },
    });
  }
  const pickerSlot = picker ? slots.find(x => x.key === picker.slotKey) ?? null : null;

  // ── Writes ────────────────────────────────────────────────────────────────

  function markSlot(key: string, busy: boolean) {
    setBusySlots(prev => {
      const next = new Set(prev);
      if (busy) next.add(key); else next.delete(key);
      return next;
    });
  }

  function rowsOfType(type: string): ConferenceAwardRow[] {
    return rows.filter(r => r.award_type === type).sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  }

  async function chooseDelegation(slot: AwardTypeConfig, index: number, existing: ConferenceAwardRow | null, code: string) {
    if (!user || !session) return;
    const slotKey = `${slot.key}:${index}`;
    if (busySlots.has(slotKey)) return;
    setError('');
    const supabase = getAuthedClient(session.access_token);
    const previous = rows;

    // Cleared
    if (!code) {
      if (!existing) return;
      setRows(prev => prev.filter(r => r.id !== existing.id));
      markSlot(slotKey, true);
      const err = await deleteNomination(supabase, existing.id);
      markSlot(slotKey, false);
      if (err) { setRows(previous); setError(err); }
      return;
    }

    const d = delegations.find(x => x.code === code);
    if (!d) return;
    const patch = {
      country_code: d.code, country_name: d.name, user_id: d.userId,
      allocation_id: d.allocationId, recipient_name: d.recipientName,
    };

    if (existing) {
      setRows(prev => prev.map(r => r.id === existing.id ? { ...r, ...patch } : r));
      markSlot(slotKey, true);
      const err = await updateNomination(supabase, existing.id, patch);
      markSlot(slotKey, false);
      if (err) { setRows(previous); setError(err); }
      return;
    }

    // New nomination: optimistic temp row, swapped for the real one
    tempSeq.current += 1;
    const tempId = `temp-${tempSeq.current}-${index}`;
    const optimistic: ConferenceAwardRow = {
      id: tempId, conference_id: conferenceId, conference_committee_id: committee.id,
      user_id: d.userId, assigned_by: user.id, award_type: slot.key, award_label: slot.label,
      country_code: d.code, country_name: d.name, society_id: null, allocation_id: d.allocationId,
      recipient_name: d.recipientName, points_awarded: slot.points, status: 'nominated',
      rationale: null, position: index + 1, published_at: null, created_at: new Date().toISOString(),
    };
    setRows(prev => [...prev, optimistic]);
    markSlot(slotKey, true);
    const { row, error: err } = await createNomination(supabase, user.id, {
      conferenceId, conferenceCommitteeId: committee.id, awardType: slot.key, awardLabel: slot.label,
      countryCode: d.code, countryName: d.name, userId: d.userId, allocationId: d.allocationId,
      recipientName: d.recipientName, rationale: null, position: index + 1,
    });
    markSlot(slotKey, false);
    if (err || !row) { setRows(previous); setError(err ?? 'Could not save the nomination.'); return; }
    setRows(prev => prev.map(r => r.id === tempId ? row : r));
  }

  async function saveRationale(row: ConferenceAwardRow) {
    if (!session || row.id.startsWith('temp-')) return;
    const text = (drafts.current[row.id] ?? row.rationale ?? '').trim();
    const next = text || null;
    if (next === (row.rationale ?? null)) return;
    const previous = rows;
    setRows(prev => prev.map(r => r.id === row.id ? { ...r, rationale: next } : r));
    const supabase = getAuthedClient(session.access_token);
    const err = await updateNomination(supabase, row.id, { rationale: next });
    if (err) { setRows(previous); setError(err); }
  }

  async function submit() {
    if (!session || lifecycleBusy) return;
    const completeness = slateCompleteness(rows, config);
    const empty = completeness.total - completeness.filled;
    // Empty slots are confirmed in place, beside the button.
    if (empty > 0 && !confirmEmpty) { setConfirmEmpty(true); return; }
    setConfirmEmpty(false);
    setError('');
    setLifecycleBusy(true);
    const supabase = getAuthedClient(session.access_token);
    const err = await submitSlate(supabase, committee.id);
    setLifecycleBusy(false);
    if (err) { setError(err); return; }
    setStampOverride(prev => ({ base: baseStamps, patch: { ...(prev?.patch ?? {}), awards_submitted_at: new Date().toISOString(), awards_return_note: null } }));
    setJustSubmitted(true);
    setTimeout(() => setJustSubmitted(false), 3000);
  }

  async function withdraw() {
    if (!session || lifecycleBusy) return;
    setError('');
    setLifecycleBusy(true);
    const supabase = getAuthedClient(session.access_token);
    const err = await withdrawSlate(supabase, committee.id);
    setLifecycleBusy(false);
    if (err) { setError(err); return; }
    setStampOverride(prev => ({ base: baseStamps, patch: { ...(prev?.patch ?? {}), awards_submitted_at: null } }));
  }

  // Never offer awards a conference has not set up (owner, 11 Oct 2026), nor
  // a committee whose set gives nothing. A published ceremony still shows.
  if (state === 'off') return null;
  if (state !== 'published' && !awardsOfferedFor(conferenceConfig, committee.id)) return null;

  const completeness = slateCompleteness(rows, config);
  const cd = deadline ? countdown(deadline, now) : null;
  const evidenceEmpty = !hasSession || (evidence !== null && evidence.length === 0);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div id="awards" className="flex flex-col gap-4" style={{ fontFamily: OUTFIT }}>
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h3 className={stacked ? 'hidden lg:block' : ''} style={{ ...CARD_TITLE_STYLE, fontSize: 24, letterSpacing: '-0.02em', overflowWrap: 'anywhere' }}>
          {committeeShort(committee.name, committee.abbreviation ?? null)} Awards
        </h3>
        <StatePill state={state} />
      </div>

      {/* State line */}
      {state === 'returned' ? (
        <SectionCard>
          <p style={{ fontSize: 16, fontWeight: 800, color: '#8B2020', margin: 0 }}>Returned by the secretariat</p>
          <p style={{ fontSize: 15, color: INK, margin: '6px 0 0 0', lineHeight: 1.55, overflowWrap: 'anywhere' }}>
            {stamps.awards_return_note}
          </p>
        </SectionCard>
      ) : (
        <p style={{ fontSize: 14.5, color: INK_SOFT, margin: 0, lineHeight: 1.55 }}>
          {STATE_COPY[state]}
          {state === 'open' && deadline && (
            <> Deadline {fmtDeadline(deadline)}{cd && !cd.past ? `, ${cd.label}` : ''}.</>
          )}
        </p>
      )}
      {state === 'open' && cd?.past && (
        <p style={{ fontSize: 14.5, fontWeight: 700, color: '#8B2020', margin: 0 }}>
          You are past the deadline. You can still submit, but tell the secretariat.
        </p>
      )}

      {rowsLoading ? (
        <div className="flex justify-center py-5"><Loader size={28} /></div>
      ) : slots.length === 0 ? (
        <p style={{ fontSize: 14.5, color: INK_SOFT, margin: 0 }}>
          The secretariat has not configured any committee awards.
        </p>
      ) : (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 236px), 1fr))' }}>
          {slots.flatMap(slot => {
            const have = rowsOfType(slot.key);
            const count = editable ? Math.max(slot.perCommittee, have.length) : Math.max(1, have.length);
            const suggestions = editable && have.length < count ? suggestionsFor(slot) : [];
            return Array.from({ length: count }, (_, i) => {
              const existing = have[i] ?? null;
              const slotKey = `${slot.key}:${i}`;
              const busy = busySlots.has(slotKey) || (existing?.id.startsWith('temp-') ?? false);
              const label = `${slot.label}${count > 1 ? ` ${i + 1}` : ''}`;
              // The allocation's CURRENT names (profile first), not the copy saved on the nomination.
              const who = existing ? delegations.find(d => d.code === existing.country_code)?.recipientName ?? existing.recipient_name : null;
              const record = existing?.country_code ? recordByCode.get(existing.country_code) : undefined;
              return (
                <SectionCard key={slotKey} className="flex flex-col items-center text-center">
                  <h4 className="[overflow-wrap:anywhere]" style={{ fontSize: 18, fontWeight: 800, color: INK, margin: 0, lineHeight: 1.25 }}>{label}</h4>
                  <div className="my-4" style={{ opacity: busy ? 0.6 : 1 }}>
                    {existing
                      ? <CircleFlag code={existing.country_code} logoUrl={seatLogoFor(existing.country_code)} label={existing.country_name} size={88} decorative />
                      : <span aria-hidden className="block rounded-full" style={{ width: 88, height: 88, backgroundColor: '#F3EFE6' }} />}
                  </div>

                  {existing ? (
                    <>
                      <p className="[overflow-wrap:anywhere]" style={{ fontSize: 20, fontWeight: 800, color: INK, margin: 0, lineHeight: 1.2 }}>{existing.country_name}</p>
                      {who && <p className="[overflow-wrap:anywhere]" style={{ fontSize: 14, color: INK_SOFT, margin: '4px 0 0' }}>{who}</p>}
                      {record && (
                        <p style={{ fontSize: 14, color: INK_SOFT, margin: '4px 0 0', fontVariantNumeric: 'tabular-nums' }}>score {Math.round(record.headline)}</p>
                      )}
                    </>
                  ) : !editable && (
                    <p style={{ fontSize: 15, color: INK_SOFT, margin: 0 }}>Not awarded</p>
                  )}

                  {editable && existing && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setPicker({ slotKey: slot.key, index: i })}
                        aria-label={`Change ${label}`}
                        className={`border-0 bg-transparent cursor-pointer px-3 rounded-lg ${FOCUS}`}
                        style={{ minHeight: 44, fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, color: INK, textDecoration: 'underline', textUnderlineOffset: 4 }}
                      >
                        Change
                      </button>
                      <input
                        type="text"
                        defaultValue={existing.rationale ?? ''}
                        key={existing.id}
                        disabled={busy}
                        placeholder="Reason (optional)"
                        aria-label={`Reason for ${label} (optional)`}
                        onChange={e => { drafts.current[existing.id] = e.target.value; }}
                        onBlur={() => saveRationale(existing)}
                        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                        className={`w-full border-0 px-3 mt-auto ${FOCUS}`}
                        style={{ height: 44, borderRadius: 10, backgroundColor: '#F3EFE6', fontFamily: OUTFIT, fontSize: 16, color: INK }}
                      />
                    </>
                  )}
                  {!editable && existing?.rationale && (
                    <p className="[overflow-wrap:anywhere]" style={{ fontSize: 14, color: INK, margin: '10px 0 0', lineHeight: 1.5 }}>{existing.rationale}</p>
                  )}

                  {editable && !existing && (
                    <>
                      <CrispButton
                        tone="forest"
                        disabled={busy}
                        onClick={() => setPicker({ slotKey: slot.key, index: i })}
                        ariaLabel={`Pick ${label}`}
                        className="w-full hover:brightness-110"
                        style={CONF_BUTTON}
                      >
                        Pick
                      </CrispButton>
                      {/* On the first open place only: a second card with the same names says nothing new. */}
                      {i === have.length && suggestions.length > 0 && (
                        <div className="w-full mt-5 text-left">
                          <p style={{ ...PICK_HEADING, margin: '0 0 4px 8px' }}>Suggested</p>
                          {suggestions.map(s => {
                            const d = delegations.find(x => x.code === s.code);
                            return d && (
                              <button
                                key={s.code}
                                type="button"
                                disabled={busy}
                                onClick={() => chooseDelegation(slot, i, null, s.code)}
                                aria-label={`Pick ${d.name} for ${label}. ${s.reason}`}
                                className={`w-full flex items-center gap-2.5 text-left border-0 bg-transparent hover:bg-[#F7F3EA] transition-colors cursor-pointer px-2 py-1.5 ${FOCUS}`}
                                style={{ borderRadius: 10, minHeight: 48, fontFamily: OUTFIT }}
                              >
                                <CircleFlag code={d.code} logoUrl={seatLogoFor(d.code)} label={d.name} size={30} decorative />
                                <span className="min-w-0 flex-1">
                                  <span className="block [overflow-wrap:anywhere]" style={{ fontSize: 14.5, fontWeight: 700, color: INK, lineHeight: 1.25 }}>{d.name}</span>
                                  <span className="block" style={{ fontSize: 13, color: INK_SOFT, lineHeight: 1.35 }}>{s.reason}</span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </SectionCard>
              );
            });
          })}
        </div>
      )}

      {pickerSlot && picker && editable && (
        <AwardPicker
          title={`${pickerSlot.label}${pickerSlot.perCommittee > 1 ? ` ${picker.index + 1}` : ''}`}
          current={rowsOfType(pickerSlot.key)[picker.index] ?? null}
          delegations={delegations}
          suggestions={suggestionsFor(pickerSlot)}
          record={recordByCode}
          heldBy={heldBy}
          taken={new Set(rowsOfType(pickerSlot.key).filter((_, j) => j !== picker.index).map(r => r.country_code ?? ''))}
          logoFor={seatLogoFor}
          onPick={code => {
            const existing = rowsOfType(pickerSlot.key)[picker.index] ?? null;
            setPicker(null);
            if (code !== (existing?.country_code ?? '')) void chooseDelegation(pickerSlot, picker.index, existing, code);
          }}
          onClose={() => setPicker(null)}
        />
      )}

      {error && (
        <p role="alert" style={{ fontSize: 14.5, fontWeight: 700, color: '#8B2020', margin: 0 }}>{error}</p>
      )}

      {/* Footer */}
      {!rowsLoading && slots.length > 0 && (state === 'open' || state === 'returned' || state === 'submitted') && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span style={{ fontSize: 14.5, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>
            {completeness.filled} of {completeness.total} awards picked
            {completeness.over.length > 0 && ` (too many: ${completeness.over.join(', ')})`}
          </span>
          {editable && confirmEmpty && completeness.total > completeness.filled ? (
            <span className="inline-flex items-center gap-2 flex-wrap">
              <CrispButton tone="line" onClick={() => setConfirmEmpty(false)}>Keep editing</CrispButton>
              <CrispButton tone="forest" onClick={submit} disabled={lifecycleBusy} className="hover:brightness-110" style={CONF_BUTTON}>
                Send with {completeness.total - completeness.filled} empty
              </CrispButton>
            </span>
          ) : editable ? (
            <CrispButton tone="forest" onClick={submit} disabled={lifecycleBusy || rows.length === 0} className="hover:brightness-110" style={CONF_BUTTON}>
              <Send size={15} aria-hidden /> Send awards
            </CrispButton>
          ) : (
            <CrispButton tone="line" onClick={withdraw} disabled={lifecycleBusy}>
              {justSubmitted ? <Check size={15} aria-hidden /> : <Undo2 size={15} aria-hidden />} {justSubmitted ? 'Submitted' : 'Withdraw'}
            </CrispButton>
          )}
        </div>
      )}

      {/* Committee Scores (prompt 134: was The Record) */}
      {(
        <SectionCard>
          <button
            type="button"
            onClick={() => setEvidenceOpen(o => !o)}
            className="w-full flex items-center justify-between focus:outline-none"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
            aria-expanded={evidenceOpen}
          >
            <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 16, color: '#1C1410' }}>Committee Scores</span>
            {evidenceOpen ? <ChevronUp size={14} style={{ color: '#6B5F52' }} /> : <ChevronDown size={14} style={{ color: '#6B5F52' }} />}
          </button>
          {evidenceOpen && (
            <div className="mt-2">
              {!conferenceStarted ? (
                <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: '#6B5F52', margin: 0 }}>
                  Score delegates in committee once the conference starts
                </p>
              ) : evidenceLoading ? (
                <div className="flex justify-center py-5"><Loader size={28} /></div>
              ) : evidenceEmpty ? (
                <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: '#6B5F52', margin: 0 }}>
                  No session record yet. Awards can still be decided by hand.
                </p>
              ) : (
                <>
                  {/* The table is 640px wide at minimum, so on a phone it is
                      already a horizontal pan. Capping its HEIGHT as well made
                      it a two-axis nested scroller in which every vertical
                      swipe was captured instead of moving the page. Below
                      `sm` the height cap is dropped and the page scrolls it. */}
                  <div className="rounded-xl max-h-none sm:max-h-[360px] overflow-y-visible sm:overflow-y-auto" style={{ overflowX: 'auto' }}>
                    <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 640, fontFamily: OUTFIT, fontSize: 12 }}>
                      <thead>
                        <tr style={{ position: 'sticky', top: 0, backgroundColor: '#F3EFE6', zIndex: 1 }}>
                          {['#', 'Delegation', 'Score', 'Speeches', 'Time', 'WP/DR', 'Paper', 'Factors', 'Notes'].map((h, i) => (
                            <th key={h} style={{ textAlign: i < 2 ? 'left' : 'right', padding: '7px 10px', fontSize: 12, fontWeight: 700, color: '#6B5F52', whiteSpace: 'nowrap' }}>
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sortedEvidence.map((r) => {
                          const code = codeFor(r.country);
                          const paper = code ? paperByCode.get(code) : undefined;
                          const ps = paper ? (PAPER_STYLES[paper] ?? PAPER_STYLES.submitted) : null;
                          const factorAvg = r.factors.length
                            ? r.factors.reduce((s, f) => s + f.average, 0) / r.factors.length
                            : null;
                          const scaleMax = r.factors[0]?.scaleMax ?? 10;
                          const num: React.CSSProperties = { textAlign: 'right', padding: '6px 10px', fontVariantNumeric: 'tabular-nums', color: '#2E2820', whiteSpace: 'nowrap' };
                          return (
                            <tr key={r.key}>
                              <td style={{ padding: '6px 10px', color: '#6B5F52', fontVariantNumeric: 'tabular-nums' }}>{ranks.get(r.country) ?? ''}</td>
                              <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>
                                <span className="inline-flex items-center gap-2">
                                  <FlagImg code={code ?? ''} size={16} logoUrl={seatLogoFor(code)} label={r.country} />
                                  <span style={{ fontWeight: 600, color: '#1C1410' }}>{r.country}</span>
                                  {r.status === 'absent' && <span style={{ fontSize: 12, color: '#8B2020', fontWeight: 700 }}>Absent</span>}
                                </span>
                              </td>
                              <td style={{ ...num, fontWeight: 700, color: 'var(--gv-main)' }}>{Math.round(r.headline)}</td>
                              <td style={num}>{r.gslSpeeches + r.caucusSpeeches}</td>
                              <td style={num}>{formatSpeakingTime(r.speakingSeconds)}</td>
                              <td style={num}>{r.workingPapers}/{r.draftResolutions}</td>
                              <td style={{ ...num }}>
                                {ps && paper ? (
                                  <span style={{ color: ps.color, fontSize: 12, fontWeight: 700 }}>
                                    {paper.charAt(0).toUpperCase() + paper.slice(1)}
                                  </span>
                                ) : <span style={{ color: '#6B5F52' }}>none</span>}
                              </td>
                              <td style={num}>{factorAvg === null ? <span style={{ color: '#6B5F52' }}>none</span> : `${factorAvg.toFixed(1)}/${scaleMax}`}</td>
                              <td style={num}>{r.comments.length}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </SectionCard>
      )}

      {/* Decision Guide (prompt 134: was How chairs decide), collapsed by default */}
      {(
        <SectionCard>
          <button
            type="button"
            onClick={toggleGuide}
            className="w-full flex items-center justify-between focus:outline-none"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
            aria-expanded={guideOpen}
          >
            <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 16, color: '#1C1410' }}>Decision Guide</span>
            {guideOpen ? <ChevronUp size={15} style={{ color: '#6B5F52' }} /> : <ChevronDown size={15} style={{ color: '#6B5F52' }} />}
          </button>
          {guideOpen && (
            <div className="mt-3">
              <ul className="m-0 p-0" style={{ listStyle: 'none' }}>
                {GUIDE_DIMENSIONS.map(d => (
                  <li key={d.name} className="flex items-baseline gap-2 py-0.5">
                    <span style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 12.5, color: 'var(--gv-main)', minWidth: 96 }}>{d.name}</span>
                    <span style={{ fontFamily: OUTFIT, fontSize: 12.5, color: '#6B5F52' }}>{d.text}</span>
                  </li>
                ))}
              </ul>
              <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: '#2E2820', margin: '10px 0 0 0', lineHeight: 1.55, fontStyle: 'italic' }}>
                Ten average speeches rarely beat three exceptional ones combined with drafting leadership.
              </p>
              <a
                href="/blog/mun-awards-guide"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 mt-2"
                style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: 'var(--gv-main-mid)', textDecoration: 'underline', textUnderlineOffset: 3 }}
              >
                Full guide <ExternalLink size={11} />
              </a>
            </div>
          )}
        </SectionCard>
      )}

      {state === 'published' && (
        <p style={{ fontSize: 14.5, color: INK_SOFT, margin: 0 }}>
          The honour roll is public at{' '}
          <a href={`/conferences/${conferenceSlug}/awards`} style={{ color: 'var(--gv-main-mid)', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>
            /conferences/{conferenceSlug}/awards
          </a>.
        </p>
      )}
    </div>
  );
}

// ── Bits ─────────────────────────────────────────────────────────────────────

/** Press to pick: the suggested delegations first, then everyone, with their record. */
function AwardPicker({ title, current, delegations, suggestions, record, heldBy, taken, logoFor, onPick, onClose }: {
  title: string;
  current: ConferenceAwardRow | null;
  delegations: DelegationOption[];
  suggestions: AwardCandidate[];
  record: Map<string, ScoreboardDelegateRow>;
  /** Country code to the awards it already holds in this committee. */
  heldBy: Map<string, string[]>;
  /** Codes already holding this same award. */
  taken: Set<string>;
  logoFor: (code: string | null | undefined) => string | null;
  onPick: (code: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = delegations
    .filter(d => !q || d.name.toLowerCase().includes(q) || (d.recipientName ?? '').toLowerCase().includes(q))
    .sort((a, b) => (record.get(b.code)?.headline ?? -1) - (record.get(a.code)?.headline ?? -1) || a.name.localeCompare(b.name));
  const reasonOf = new Map(suggestions.map(s => [s.code, s.reason]));

  const row = (d: DelegationOption, reason?: string) => {
    const r = record.get(d.code);
    const speeches = r ? r.gslSpeeches + r.caucusSpeeches : 0;
    const facts = [
      d.recipientName,
      reason ?? (r && speeches > 0 ? `${plainSpeakingTime(r.speakingSeconds)}, ${speeches} speech${speeches === 1 ? '' : 'es'}` : null),
      heldBy.get(d.code)?.join(', '),
    ].filter((x): x is string => !!x);
    const isCurrent = current?.country_code === d.code;
    return (
      <button
        key={d.code}
        type="button"
        disabled={taken.has(d.code)}
        aria-pressed={isCurrent}
        onClick={() => onPick(d.code)}
        className={`w-full flex items-center gap-3 text-left border-0 px-2.5 py-2 transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 ${isCurrent ? 'bg-[#F1ECE1]' : 'bg-transparent enabled:hover:bg-[#F7F3EA]'} ${FOCUS}`}
        style={{ borderRadius: POPUP_INNER_RADIUS, fontFamily: OUTFIT, minHeight: 56 }}
      >
        <CircleFlag code={d.code} logoUrl={logoFor(d.code)} label={d.name} size={36} decorative />
        <span className="min-w-0 flex-1">
          <span className="block [overflow-wrap:anywhere]" style={{ fontSize: 15.5, fontWeight: 700, color: INK, lineHeight: 1.25 }}>{d.name}</span>
          {facts.map((f, i) => (
            <span key={i} className="block [overflow-wrap:anywhere]" style={{ fontSize: 13, color: INK_SOFT, lineHeight: 1.4 }}>{f}</span>
          ))}
        </span>
        {r && <span style={{ fontSize: 18, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' }}>{Math.round(r.headline)}</span>}
      </button>
    );
  };

  return (
    <PopupCard
      title={title}
      onClose={onClose}
      width={520}
      footer={current ? <CrispButton tone="line" onClick={() => onPick('')}>Remove this pick</CrispButton> : undefined}
    >
      <input
        type="search"
        value={query}
        onChange={e => setQuery(e.target.value)}
        placeholder="Search delegations"
        aria-label="Search delegations"
        className={`w-full border-0 px-3.5 ${FOCUS}`}
        style={{ height: 46, borderRadius: POPUP_INNER_RADIUS, backgroundColor: '#F1ECE1', fontFamily: OUTFIT, fontSize: 16, color: INK }}
      />
      {!q && suggestions.length > 0 && (
        <>
          <h3 style={{ ...PICK_HEADING, margin: '16px 10px 4px' }}>Suggested</h3>
          {suggestions.map(s => {
            const d = delegations.find(x => x.code === s.code);
            return d ? row(d, s.reason) : null;
          })}
          <h3 style={{ ...PICK_HEADING, margin: '16px 10px 4px' }}>All Delegations</h3>
        </>
      )}
      <div className={q || suggestions.length === 0 ? 'mt-3' : ''}>
        {shown.filter(d => q || !reasonOf.has(d.code)).map(d => row(d))}
        {shown.length === 0 && (
          <p style={{ fontFamily: OUTFIT, fontSize: 14, color: INK_SOFT, margin: '8px 10px' }}>
            {q ? 'No delegation matches that name.' : 'No delegations are allocated in this committee yet.'}
          </p>
        )}
      </div>
    </PopupCard>
  );
}

function StatePill({ state }: { state: SlateState }) {
  const style: Record<SlateState, { bg: string; color: string; Icon: typeof Lock | null }> = {
    off: { bg: 'transparent', color: '#6B5F52', Icon: null },
    open: { bg: 'color-mix(in srgb, var(--gv-accent-light) 35%, transparent)', color: '#8A6614', Icon: Clock },
    returned: { bg: 'rgba(139,32,32,0.1)', color: '#8B2020', Icon: Undo2 },
    submitted: { bg: 'color-mix(in srgb, var(--gv-main-light) 13%, transparent)', color: 'var(--gv-main-mid)', Icon: Send },
    approved: { bg: 'color-mix(in srgb, var(--gv-main) 12%, transparent)', color: 'var(--gv-main)', Icon: Lock },
    published: { bg: 'color-mix(in srgb, var(--gv-accent-light) 50%, transparent)', color: '#7A5A20', Icon: Megaphone },
  };
  const s = style[state];
  const label: Record<SlateState, string> = {
    off: 'Off', open: 'Not submitted', returned: 'Returned', submitted: 'Submitted', approved: 'Approved', published: 'Announced',
  };
  return (
    <span className="inline-flex items-center gap-1.5" style={{ color: s.color, fontFamily: OUTFIT, fontSize: 12, fontWeight: 700 }}>
      {s.Icon && <s.Icon size={13} />}
      {label[state]}
    </span>
  );
}
