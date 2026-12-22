'use client';
// Gavelling Crisis: the backroom inbox. The page is a ONE-BY-ONE reader (DirectiveReader): one directive large in
// front, the next ones of the chosen lane stepping off to the right, each smaller; clicking one brings it forward and
// pressing the front one (or Respond) opens it as a pop-up with the "What happens when you send" panel docked beside
// it (DirectivePopup). The lanes (Mine, Unassigned, All open, Waiting for delegate, Answered) and the filters stay as
// a compact bar above. Each card shows the responsible backroomer's picture on its bottom row, which hands the directive to someone else. The lanes that wait for a staff reply (Mine, Unassigned, All open) also hold meeting requests and delegates
// whose character needs replacing, inline with the directives (inboxItems.tsx; owner, 1 Nov 2026), and delegates' unanswered messages to the backroom (14 Dec 2026). A notification's ?d=<id> brings that directive forward and opens it. Used at /directives and
// as the backroomer's home.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleCheck, Hourglass, Inbox, Landmark, ListChecks, Palette, Search, Tag, UserRound, UsersRound, type LucideIcon } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { notifyErr } from '@/lib/appNotify';
import { CLOSED_DIRECTIVE_STATUSES, assignDirective, countDirectives, crisisError, listClosedDirectivesPage, listDirectives, markDrafting } from '@/lib/crisis/api';
import { useCrisisLive, useSingleFlight } from '@/lib/crisis/live';
import { KIND_LABEL, THEMES, type Directive } from '@/lib/crisis/types';
import { Btn, Card, CK, Segmented, fieldStyle } from '../../crisisKit';
import DirectiveReader from './DirectiveReader';
import { useNow } from './useNow';
import { staffLoads } from '../command/commandData';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import DirectivePopup from './DirectivePopup';
import { MyDraftsButton, MyDraftsPanel, useReplyDraftList } from './MyReplyDrafts';
import DirectiveDeepLink from '../notifications/DirectiveDeepLink';
import { buildExtras, extraInLane, extraMatchesFilters, isDirectiveItem, mergeInbox, useInboxMeetings, useInboxMessages, type ReaderItem } from './inboxItems';
import {
  CREATABLE_KINDS, NO_FILTERS, buildNames, inLane, lastAnsweredByAuthor, matchesFilters, sortDirectives,
  type Filters, type Lane, type QueueOrder,
} from './directiveKit';

const LANE_ICON: Record<Lane, LucideIcon> = { mine: UserRound, unclaimed: Inbox, open: ListChecks, waiting: Hourglass, answered: CircleCheck };

/** The lanes as icon tabs: the word, then its count as a bold number. */
function LaneTabs({ value, options, onChange }: { value: Lane; options: Array<{ value: Lane; label: string; count: number }>; onChange: (l: Lane) => void }) {
  return (
    <div role="tablist" aria-label="Directive lanes" className="inline-flex" style={{ background: CK.well, borderRadius: 13, padding: 3, gap: 2 }}>
      {options.map((o) => {
        const on = o.value === value;
        const I = LANE_ICON[o.value];
        return (
          <button key={o.value} role="tab" aria-selected={on} onClick={() => onChange(o.value)}
            className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{ border: 0, gap: 6, padding: '6px 11px', borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: CK.font,
              background: on ? CK.card : 'transparent', color: on ? CK.forest : CK.inkSoft, boxShadow: on ? CK.shadowSm : 'none' }}>
            <I size={15} strokeWidth={1.5} aria-hidden style={{ color: on ? CK.red : CK.muted }} />
            {o.label}
            <b style={{ fontVariantNumeric: 'tabular-nums', fontSize: 13.5, color: on ? CK.red : CK.ink }}>{o.count}</b>
          </button>
        );
      })}
    </div>
  );
}

/** A grey loading block that fills its slot. */
function Ghost({ r }: { r: number }) {
  return <span className="animate-pulse" style={{ display: 'block', height: '100%', width: '100%', borderRadius: r, background: 'rgba(110,30,30,0.08)' }} />;
}

/** A filter dropdown with its icon in front. */
function FilterBox({ icon, width, children }: { icon: LucideIcon; width: number; children: React.ReactNode }) {
  const I = icon;
  return (
    <div className="flex items-center max-md:!w-[calc(50%-4px)]" style={{ width, gap: 6 }}>
      <I size={16} strokeWidth={1.5} aria-hidden style={{ color: CK.red, flex: 'none' }} />
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}

export default function BackroomInbox() {
  const { ref, staff, memberId, core, settings } = useCrisis();
  const names = useMemo(() => buildNames(core.cabinets, core.characters, core.members), [core]);

  const [directives, setDirectives] = useState<Directive[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lane, setLane] = useState<Lane>('mine') // always opens on Mine, even when it is empty (owner, 14 Dec 2026);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [order, setOrder] = useState<QueueOrder>(settings.queueOrder);
  /** The directive in front of the reader, and whether its pop-up is open. */
  const [focusId, setFocusId] = useState<string | null>(null);
  const [popupOpen, setPopupOpen] = useState(false);
  const now = useNow();
  const [notesVersion, setNotesVersion] = useState(0);
  const loadedOnce = useRef(false);
  // Older finished directives, loaded a page at a time on "Show older"; and the database's counts for the finished ones.
  const [older, setOlder] = useState<Directive[]>([]);
  const [totals, setTotals] = useState<{ answered: number; closed: number } | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  // "My drafts": the unsent replies kept on this device, one per directive.
  const replyDrafts = useReplyDraftList(ref.id);
  const [showDrafts, setShowDrafts] = useState(false);

  // A re-read asked for while one runs is queued once, never dropped.
  const read = useCallback(async () => {
    try {
      const [rows, answered, closed] = await Promise.all([
        listDirectives(ref),
        countDirectives(ref, ['answered']).catch(() => null),
        countDirectives(ref, CLOSED_DIRECTIVE_STATUSES).catch(() => null),
      ]);
      loadedOnce.current = true;
      setDirectives(rows);
      if (answered !== null && closed !== null) setTotals({ answered, closed });
      setLoadError(null);
    } catch (e) {
      // A failed re-read keeps what is on screen; only the first load shows the problem.
      if (!loadedOnce.current) setLoadError(crisisError(e, 'Could not load the directives.'));
      else notifyErr(crisisError(e, 'Could not refresh the directives.'), 'crisis-directives-refresh');
    }
  }, [ref]);
  const load = useSingleFlight(read);

  useEffect(() => {
    if (!staff) return;
    const t = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(t);
  }, [staff, load]);
  useCrisisLive(staff ? ref.id : null, ['crisis_directives', 'crisis_directive_notes'], (changed) => {
    void load();
    if (!changed || changed.has('crisis_directive_notes')) setNotesVersion((v) => v + 1);
  });

  // The page's list plus any older pages; a fresh read of a directive wins over an older page's copy.
  const merged = useMemo(() => {
    if (!older.length) return directives ?? [];
    const have = new Set((directives ?? []).map((d) => d.id));
    return [...(directives ?? []), ...older.filter((d) => !have.has(d.id))];
  }, [directives, older]);
  const all = useMemo(() => merged.filter((d) => d.status !== 'withdrawn'), [merged]);
  const closedLoaded = useMemo(() => merged.filter((d) => CLOSED_DIRECTIVE_STATUSES.includes(d.status)).length, [merged]);
  const hasOlder = !!totals && closedLoaded < totals.closed;
  const showOlder = async () => {
    const oldest = merged.filter((d) => CLOSED_DIRECTIVE_STATUSES.includes(d.status)).reduce((m, d) => Math.min(m, d.no), Infinity);
    if (!Number.isFinite(oldest) || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await listClosedDirectivesPage(ref, oldest);
      setOlder((o) => [...o, ...page]);
    } catch (e) { notifyErr(crisisError(e, 'Could not load older directives.'), 'crisis-directives-older'); }
    finally { setLoadingOlder(false); }
  };
  const lastAnswered = useMemo(() => lastAnsweredByAuthor(all), [all]);
  // How many open directives each staff member has: the list on a card's responsible picture, to hand a directive to someone else.
  const openCounts = useMemo(() => new Map(staffLoads(core.members, all, now).map((l) => [l.member.id, l.open.length])), [core.members, all, now]);

  // Meeting requests and delegates who need a new character sit in the same lanes, inline with the directives.
  const { meetings, reload: reloadMeetings } = useInboxMeetings(ref, staff);
  // Delegates' messages to the backroom nobody has answered join them (round 2): a card opens the conversation on the Messages page.
  const { threads, reload: reloadThreads } = useInboxMessages(ref, staff);
  const extras = useMemo(() => buildExtras(meetings, core.characters, core.members, threads), [meetings, core.characters, core.members, threads]);

  const counts = useMemo(() => {
    const c: Record<Lane, number> = { mine: 0, unclaimed: 0, open: 0, waiting: 0, answered: 0 };
    for (const d of all) for (const l of Object.keys(c) as Lane[]) if (inLane(d, l, memberId)) c[l] += 1;
    for (const x of extras) for (const l of Object.keys(c) as Lane[]) if (extraInLane(x, l, memberId)) c[l] += 1;
    // The answered count is the database's, not the number loaded so far.
    if (totals) c.answered = totals.answered;
    return c;
  }, [all, extras, memberId, totals]);

  const queue = useMemo<ReaderItem[]>(
    () => mergeInbox(
      sortDirectives(all.filter((d) => inLane(d, lane, memberId) && matchesFilters(d, filters, names)), order, lane, lastAnswered),
      extras.filter((x) => extraInLane(x, lane, memberId) && extraMatchesFilters(x, filters, names)),
      order,
    ),
    [all, extras, lane, memberId, filters, names, order, lastAnswered],
  );
  // The directives alone: what the pop-up's arrows move through.
  const directiveQueue = useMemo(() => queue.filter(isDirectiveItem), [queue]);

  // The directive in front: the one picked, else the first of the lane.
  const front = useMemo(() => queue.find((d) => d.id === focusId) ?? queue[0] ?? null, [queue, focusId]);
  // The pop-up shows the directive it was opened on even when a re-read moves it out of the lane.
  const [popupId, setPopupId] = useState<string | null>(null);
  const selected = useMemo(() => (popupOpen ? all.find((d) => d.id === popupId) ?? null : null), [all, popupOpen, popupId]);
  const openPopup = (d: Directive) => { setFocusId(d.id); setPopupId(d.id); setPopupOpen(true); };
  // "Take over" on a directive a teammate was writing: the database moves the writing mark to you, then it opens.
  const takeOver = (d: Directive) => {
    // Taking over also moves the directive into your Mine lane.
    void markDrafting(ref, d.id, true).then(() => assignDirective(ref, d.id)).catch(() => { /* the pop-up still opens */ }).then(() => load());
    openPopup(d);
  };

  // A notification link (?d=<id>): select that directive and switch to a lane that holds it.
  const [linkedId, setLinkedId] = useState<string | null>(null);
  useEffect(() => {
    if (!linkedId) return;
    const d = all.find((x) => x.id === linkedId);
    if (!d) return;
    const lanes: Lane[] = ['mine', 'unclaimed', 'open', 'waiting', 'answered'];
    const target = inLane(d, lane, memberId) ? lane : lanes.find((l) => inLane(d, l, memberId));
    /* eslint-disable react-hooks/set-state-in-effect */
    if (target && target !== lane) setLane(target);
    setFilters(NO_FILTERS);
    setFocusId(d.id);
    setPopupId(d.id);
    setPopupOpen(true);
    setLinkedId(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [linkedId, all, lane, memberId]);

  const afterChange = (what: 'claimed' | 'assigned' | 'answered') => {
    // Answering moves the reader on to the next directive of the lane; the last one closes it.
    if (what === 'answered') {
      const at = directiveQueue.findIndex((x) => x.id === popupId);
      const next = at < 0 ? null : (directiveQueue[at + 1] ?? directiveQueue[at - 1] ?? null);
      setFocusId(next ? next.id : null);
      setPopupId(next ? next.id : null);
      if (!next) setPopupOpen(false);
    }
    void load();
  };

  const staffMembers = core.members.filter((m) => m.role === 'director' || m.role === 'assistant_director' || m.role === 'backroomer');
  const cabinetOptions = [{ value: '', label: 'All cabinets' }, ...core.cabinets.map((c) => ({ value: c.id, label: c.name }))];
  const backroomerOptions = [
    { value: '', label: 'All backroomers' }, { value: 'none', label: 'Unassigned' },
    ...staffMembers.map((m) => ({ value: m.id, label: m.display_name })),
  ];
  const themeOptions = [{ value: '', label: 'All themes' }, ...THEMES.map((t) => ({ value: t, label: t }))];
  const kindOptions = [{ value: '', label: 'All kinds' }, ...CREATABLE_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))];
  const setF = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));

  if (!staff) {
    return <Card style={{ marginTop: 8 }}><h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Only Crisis Staff Can See the Backroom</h2></Card>;
  }

  const laneOptions: Array<{ value: Lane; label: string; count: number }> = [
    { value: 'mine', label: 'Mine', count: counts.mine },
    { value: 'unclaimed', label: 'Unassigned', count: counts.unclaimed },
    { value: 'open', label: 'All open', count: counts.open },
    { value: 'waiting', label: 'Waiting for delegate', count: counts.waiting },
    { value: 'answered', label: 'Answered', count: counts.answered },
  ];

  const emptyText: Record<Lane, string> = {
    mine: 'Nothing waiting for you', unclaimed: 'Nothing is waiting for a reply', open: 'Nothing is waiting for a reply',
    waiting: 'Nobody is waiting on a delegate', answered: 'Nothing answered yet',
  };

  return (
    <div className="flex flex-col" style={{ gap: 10, marginTop: 6, width: '100%' }}>
      <DirectiveDeepLink onId={setLinkedId} />
      <div className="flex items-center justify-between flex-wrap" style={{ gap: 10 }}>
        <h1 className="flex items-center" style={{ margin: 0, gap: 8, fontSize: 22, fontWeight: 800, color: CK.ink }}><ListChecks size={22} strokeWidth={1.5} aria-hidden style={{ color: CK.red }} />Directives</h1>
        <div className="flex items-center flex-wrap" style={{ gap: 8, maxWidth: '100%' }}>
          <MyDraftsButton count={replyDrafts.length} open={showDrafts} onToggle={() => setShowDrafts((v) => !v)} />
          <div style={{ maxWidth: '100%', overflowX: 'auto' }}>
            <LaneTabs value={lane} options={laneOptions} onChange={setLane} />
          </div>
        </div>
      </div>

      {showDrafts && (
        <MyDraftsPanel
          crisisId={ref.id}
          drafts={replyDrafts}
          directives={merged}
          names={names}
          onOpen={(d) => {
            // Bring the lane that holds it forward, then open it.
            const lanes: Lane[] = ['mine', 'unclaimed', 'open', 'waiting', 'answered'];
            const target = inLane(d, lane, memberId) ? lane : lanes.find((l) => inLane(d, l, memberId));
            if (target && target !== lane) setLane(target);
            setFilters(NO_FILTERS);
            openPopup(d);
            setShowDrafts(false);
          }}
        />
      )}

      <div className="flex items-center flex-wrap" style={{ gap: 8 }}>
        <FilterBox icon={Landmark} width={185}><GSelect size="sm" aria-label="Cabinet" value={filters.cabinet} options={cabinetOptions} onChange={(v) => setF({ cabinet: v })} /></FilterBox>
        <FilterBox icon={UsersRound} width={195}><GSelect size="sm" aria-label="Backroomer" value={filters.backroomer} options={backroomerOptions} onChange={(v) => setF({ backroomer: v })} /></FilterBox>
        <FilterBox icon={Palette} width={175}><GSelect size="sm" aria-label="Theme" value={filters.theme} options={themeOptions} onChange={(v) => setF({ theme: v })} /></FilterBox>
        <FilterBox icon={Tag} width={195}><GSelect size="sm" aria-label="Kind" value={filters.kind} options={kindOptions} onChange={(v) => setF({ kind: v })} /></FilterBox>
        <label className="relative max-md:!max-w-none" style={{ flex: '1 1 200px', maxWidth: 360 }}>
          <Search size={15} strokeWidth={1.5} aria-hidden style={{ position: 'absolute', left: 10, top: 12, color: CK.muted }} />
          <input value={filters.search} onChange={(e) => setF({ search: e.target.value })} aria-label="Search directives"
            placeholder="Search number, title, author, text" style={{ ...fieldStyle, padding: '8px 10px 8px 32px', fontSize: 'var(--crisis-field-size, 14.5px)', minHeight: 38 }} />
        </label>
        <span className="flex-1" />
        <Segmented ariaLabel="Queue order" value={order} onChange={(o) => { setOrder(o); setFocusId(null); }}
          options={[{ value: 'fair', label: 'Fair' }, { value: 'oldest', label: 'Oldest' }, { value: 'newest', label: 'Newest' }]} />
      </div>

      {directives === null && !loadError && (
        <div className="relative" style={{ height: 'clamp(470px, calc(100dvh - 232px), 800px)' }} aria-busy="true">
          <div style={{ position: 'absolute', left: 0, top: 14, bottom: 6, width: 'clamp(480px, 60%, 820px)', maxWidth: '100%' }}><Ghost r={24} /></div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="hidden min-[900px]:block" style={{ position: 'absolute', top: '50%', height: 150, width: 'clamp(200px, 20%, 290px)', transform: `translateY(-50%) scale(${1 - i * 0.08})`, transformOrigin: 'left center', left: `calc(clamp(480px, 60%, 820px) + 18px + ${i * 175}px)` }}><Ghost r={18} /></div>
          ))}
        </div>
      )}
      {loadError && (
        <Card style={{ padding: 16 }}>
          <p style={{ margin: '0 0 8px', fontSize: 14, color: CK.inkSoft }}>{loadError}</p>
          <Btn onClick={() => { setLoadError(null); void load(); }}>Try again</Btn>
        </Card>
      )}
      {directives !== null && queue.length === 0 && (
        <Card className="max-md:!h-[220px]" style={{ height: 'clamp(470px, calc(100dvh - 232px), 800px)', display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <div>
            <ListChecks size={34} strokeWidth={1.5} aria-hidden style={{ color: CK.red, margin: '0 auto 10px' }} />
            <p style={{ margin: 0, fontSize: 18, fontWeight: 800, color: CK.ink }}>{emptyText[lane]}</p>
          </div>
        </Card>
      )}
      {lane === 'answered' && hasOlder && directives !== null && (
        <div className="flex items-center" style={{ gap: 10 }}>
          <span style={{ fontSize: 13, color: CK.inkSoft }}>Showing the newest {closedLoaded} finished directives.</span>
          <Btn tone="ghost" size="sm" disabled={loadingOlder} onClick={() => { void showOlder(); }}>{loadingOlder ? 'Loading' : 'Show older'}</Btn>
        </div>
      )}
      {directives !== null && queue.length > 0 && (
        <DirectiveReader
          queue={queue} focusId={front?.id ?? null} onFocus={setFocusId} onOpen={openPopup} onTakeOver={takeOver} active={!popupOpen}
          names={names} lane={lane} now={now} openCounts={openCounts} onChanged={() => { void load(); void reloadMeetings(); void reloadThreads(); }}
        />
      )}

      {selected && (
        <DirectivePopup directive={selected} queue={directiveQueue} onSelect={(id) => { setFocusId(id); setPopupId(id); }} notesVersion={notesVersion} onChanged={afterChange} onClose={() => setPopupOpen(false)} />
      )}
    </div>
  );
}
