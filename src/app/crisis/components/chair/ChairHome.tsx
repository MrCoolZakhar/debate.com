'use client';
// Gavelling Crisis: the chair's home, "Front Room": ONE calm screen that fits (1024px and up, no page scrolling; a card scrolls inside itself).
// What a chair needs and nothing else (owner, 14 Dec 2026, round 2). Left: their room (its state and the one button that opens the chair
// console), "Waiting for You" (the cabinet directives that need their decision, read and decided in the pop-up, ChairDirectivePrompt.tsx)
// and the cabinet's resources as one slim row. Right: Crisis News and the approved meetings (who leaves the room). The list of every
// cabinet directive, requests waiting in Meetings and the meeting history live on their own pages (Directives, Meetings). Below 1024px the
// cards stack, Waiting for You first.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Boxes, CalendarCheck, CalendarClock, ChevronRight, MonitorPlay, Newspaper } from 'lucide-react';
import { crisisError, listDirectives, listMeetings, loadChairRooms, loadResources, type CrisisRef } from '@/lib/crisis/api';
import { useCrisisLive } from '@/lib/crisis/live';
import { meetingInProgress } from '@/lib/crisis/meetings';
import { useClockOverlay } from '@/lib/crisis/meetingClockStore';
import type { Committee } from '@/lib/types';
import { isPie, pieOf } from '@/lib/crisis/resourceKinds';
import type { Directive, Meeting, Resource, ResourceType } from '@/lib/crisis/types';
import { serverNow } from '@/lib/serverClock';
import { crisisBase, useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { Card, CardTitle, CK, resourceIcon, scenarioLabel, Skeleton, Tick } from '../../crisisKit';
import DirectiveDeepLink from '../notifications/DirectiveDeepLink';
import { FromMap } from '../resources/PieCard';
import { PieLegend, SharePie } from '../resources/SharePie';
import ParamDeepLink, { flashResourcesBlock } from '../notifications/ParamDeepLink';
import { useMeetingPeople } from '../meetings/MeetingRequestsStrip';
import { ReadyCard, RunningCard, approvedFirst, useDrafts, type MeetingDesk } from '../meetings/MeetingBoard';
import { MB_CSS } from '../meetings/meetingBoardCss';
import { useCrisisNews } from '../news/useCrisisNews';
import { useRoom } from '../delegate/useCrisisRoom';
import { CrisisNewsList } from '../command/cabinetFeeds';
import { openChairDirective } from './chairDirectiveKit';
import ChairWaitingCard from './ChairWaitingCard';

interface Room { cabinetId: string; name: string; code: string | null; chairPassword: string | null }

/** The room each of the chair's cabinets sits in: its code and chair password, from the database's chair-only read
 *  (a chair cannot read the committees table). */
async function loadRooms(ref: CrisisRef, cabinets: Array<{ id: string; name: string }>): Promise<Room[]> {
  const rows = await loadChairRooms(ref);
  const byCabinet = new Map(rows.map((x) => [x.cabinet_id, x]));
  return cabinets.map((c) => {
    const row = byCabinet.get(c.id);
    return { cabinetId: c.id, name: c.name, code: row?.code ?? null, chairPassword: row?.chair_password ?? null };
  });
}

/** What the room is doing, in the words the chair console uses. */
function phaseWord(c: Committee): string {
  if (c.endedAt) return 'Ended';
  if (c.suspendedAt || c.phase === 'adjourned') return 'Suspended';
  switch (c.phase) {
    case 'pre-session': case 'roll-call': return 'Roll call';
    case 'speakers-list': return 'Speakers list';
    case 'moderated-caucus': return 'Moderated caucus';
    case 'unmoderated-caucus': return c.caucus?.isConsultation ? 'Consultation of the whole' : 'Unmoderated caucus';
    case 'voting': return 'Voting';
    default: return 'In session';
  }
}

/** One room: its state (what it is doing, who is present, who has the floor) and the one button that opens the chair console. */
function RoomRow({ room, showName }: { room: Room; showName: boolean }) {
  const { committee, loaded, failed } = useRoom(room.code);
  const present = committee ? committee.delegates.filter((d) => d.status !== 'absent').length : 0;
  const total = committee ? committee.delegates.length : 0;
  const floor = committee ? committee.currentSpeaker?.country ?? (committee.phase === 'moderated-caucus' ? committee.caucus?.currentSpeaker ?? null : null) : null;
  return (
    <div className="grid" style={{ gap: 10 }}>
      {showName && <b style={{ fontSize: 14, color: CK.ink, overflowWrap: 'anywhere' }}>{room.name}</b>}
      {room.code ? (
        <>
          {!loaded ? <Skeleton h={34} r={12} /> : failed || !committee ? (
            <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>The room state did not load. The console still opens.</p>
          ) : (
            <div className="flex flex-wrap items-baseline" style={{ gap: '4px 22px' }}>
              <span style={{ fontSize: 18, fontWeight: 800, color: CK.ink }}>{phaseWord(committee)}</span>
              <span className="inline-flex items-baseline" style={{ gap: 6 }}>
                <b style={{ fontSize: 24, lineHeight: 1, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: CK.ink }}><Tick value={present} /></b>
                <span style={{ fontSize: 13, fontWeight: 700, color: CK.inkSoft }}>of {total} present</span>
              </span>
              {floor && <span style={{ fontSize: 13.5, fontWeight: 700, color: CK.red, overflowWrap: 'anywhere' }}>{floor} has the floor</span>}
            </div>
          )}
          <Link
            // A crisis chair joins through the join page (like the Crisis Director's "Join as chair"); /chair/<code> alone is the read-only view.
            href={`/join?code=${encodeURIComponent(room.chairPassword ? `${room.code}-${room.chairPassword}` : room.code)}&mode=chair`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{ textDecoration: 'none', borderRadius: 12, padding: '11px 16px', fontSize: 15, fontWeight: 700, background: CK.greenBtn, color: '#FFFFFF', boxShadow: CK.shadowSm }}
          >
            <MonitorPlay size={18} strokeWidth={1.5} aria-hidden />
            Open chair console
          </Link>
        </>
      ) : (
        <span style={{ fontSize: 13.5, color: CK.inkSoft }}>The committee room is not ready yet</span>
      )}
    </div>
  );
}

/** The approved meetings of the chair's cabinet, with their clocks (a chair may run the clock, only the backroom decides; owner, 1 Nov 2026).
 *  Requests waiting for a decision and the history are on the Meetings page. */
function ChairMeetings() {
  const { ref, core, cabinetId } = useCrisis();
  const people = useMeetingPeople(ref, true);
  const [fetched, setFetched] = useState<Meeting[] | null>(null);
  const meetings = useClockOverlay(fetched);
  const [now, setNow] = useState(() => serverNow());
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try { const r = await listMeetings(ref); if (mine === seq.current) setFetched(r); }
    catch { /* a failed re-read keeps what is on screen; the next ping or poll tries again */ }
  }, [ref]);
  useEffect(() => {
    const t = window.setTimeout(() => { void load(); }, 0);
    const tick = window.setInterval(() => setNow(serverNow()), 30_000);
    return () => { window.clearTimeout(t); window.clearInterval(tick); };
  }, [load]);
  useCrisisLive(ref.id, ['crisis_meetings'], () => { void load(); });

  // Only meetings that involve a character of this cabinet, never another cabinet's (docs/crisis/sql/039).
  const involvesMine = useCallback((m: Meeting): boolean => {
    if (!cabinetId) return true;
    const ids = [...m.character_ids, ...(m.requested_by_character ? [m.requested_by_character] : [])];
    return ids.some((id) => (people.get(id)?.cabinet_id ?? core.characters.find((c) => c.id === id)?.cabinet_id) === cabinetId);
  }, [cabinetId, people, core.characters]);
  const mine = useMemo(() => (meetings ?? []).filter((m) => involvesMine(m)), [meetings, involvesMine]);
  const approved = useMemo(() => approvedFirst(mine), [mine]);
  const running = approved.filter(meetingInProgress).length;
  const drafts = useDrafts();
  const desk: MeetingDesk = { refx: ref, people, cabinets: core.cabinets, members: core.members, now, canAct: false, canClock: involvesMine, onChanged: () => void load() };

  return (
    <Card warm className="fr-pane fr-grow">
      <CardTitle
        icon={<CalendarCheck size={18} strokeWidth={1.5} />}
        right={
          <Link
            href={`${crisisBase(ref)}/meetings`}
            className="inline-flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{ fontSize: 13, fontWeight: 800, color: CK.forest, textDecoration: 'underline' }}
          >
            All meetings<ChevronRight size={14} strokeWidth={1.6} aria-hidden />
          </Link>
        }
      >
        Meetings
      </CardTitle>
      <div className="fr-body">
        {meetings === null ? <Skeleton h={90} r={18} /> : (
          <>
            {approved.length > 0 ? (
              <p className="flex items-baseline gap-2" style={{ margin: 0 }}>
                <b style={{ fontSize: 24, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.ok }}>{approved.length}</b>
                <span style={{ fontSize: 13, fontWeight: 700, color: CK.inkSoft }}>approved{running > 0 ? `, ${running} running now` : ''}</span>
              </p>
            ) : (
              <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>No meetings are approved yet.</p>
            )}
            {approved.length > 0 && (
              <div className="flex flex-col" style={{ gap: 12, padding: '12px 4px 8px' }}>
                <style>{MB_CSS}</style>
                {approved.map((m) => (meetingInProgress(m)
                  ? <RunningCard key={m.id} m={m} desk={desk} drafts={drafts} plain />
                  : <ReadyCard key={m.id} m={m} desk={desk} drafts={drafts} plain />))}
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

const DASH_CSS = `
.fr-wrap { display: flex; flex-direction: column; gap: 12px; padding-top: 6px; }
.fr-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.fr-col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
@media (max-width: 1023px) { .fr-col-l { order: -1; } }
@media (min-width: 1024px) and (min-height: 620px) {
  .fr-wrap { height: calc(100dvh - 78px); }
  .fr-grid { flex: 1; min-height: 0; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
  .fr-col { min-height: 0; }
  .fr-pane { display: flex; flex-direction: column; min-height: 0; }
  .fr-grow { flex: 1 1 0; }
  .fr-fixed { flex: none; }
  .fr-body { flex: 1; min-height: 0; overflow-y: auto; }
  .fr-body-cap { max-height: 24dvh; overflow-y: auto; }
}
`;

export default function ChairHome() {
  const v = useCrisis();
  const { ref, cabinetId, core } = v;
  const { items: news } = useCrisisNews(ref);

  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [directives, setDirectives] = useState<Directive[] | null>(null);
  const [res, setRes] = useState<{ types: ResourceType[]; resources: Resource[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deepTick, setDeepTick] = useState(0);
  const seq = useRef({ d: 0, r: 0 });
  const deepId = useRef<string | null>(null);

  const myCabinets = useMemo(() => (cabinetId ? core.cabinets.filter((c) => c.id === cabinetId) : core.cabinets), [core.cabinets, cabinetId]);

  useEffect(() => {
    let cancelled = false;
    loadRooms(ref, myCabinets)
      .then((r) => { if (!cancelled) setRooms(r); })
      .catch(() => { if (!cancelled) setRooms(myCabinets.map((c) => ({ cabinetId: c.id, name: c.name, code: null, chairPassword: null }))); });
    return () => { cancelled = true; };
  }, [ref, myCabinets]);

  const readDirectives = useCallback(async () => {
    const mine = ++seq.current.d;
    try { const d = await listDirectives(ref); if (mine === seq.current.d) { setDirectives(d); setError(null); } }
    catch (e) { if (mine === seq.current.d) setError(crisisError(e, 'Could not refresh this page.')); }
  }, [ref]);
  const readResources = useCallback(async () => {
    const mine = ++seq.current.r;
    try { const r = await loadResources(ref); if (mine === seq.current.r) { setRes(r); setError(null); } }
    catch (e) { if (mine === seq.current.r) setError(crisisError(e, 'Could not refresh this page.')); }
  }, [ref]);

  useEffect(() => {
    const t = window.setTimeout(() => { void readDirectives(); void readResources(); }, 0);
    return () => window.clearTimeout(t);
  }, [readDirectives, readResources]);
  useCrisisLive(ref.id, ['crisis_directives', 'crisis_resources', 'crisis_resource_types'], (changed) => {
    if (changed === null || changed.has('crisis_directives')) void readDirectives();
    if (changed === null || changed.has('crisis_resources') || changed.has('crisis_resource_types')) void readResources();
  });

  // A notification link (?d=<directive id>) opens that directive in the pop-up once the list is read.
  const onDeepId = useCallback((id: string) => { deepId.current = id; setDeepTick((x) => x + 1); }, []);
  useEffect(() => {
    void deepTick;
    const id = deepId.current;
    if (!id || !directives) return;
    deepId.current = null;
    const hit = directives.find((d) => d.id === id);
    if (hit) openChairDirective(hit);
  }, [deepTick, directives]);

  const crisis = core.crisis;
  const typeById = useMemo(() => new Map((res?.types ?? []).map((t) => [t.id, t])), [res]);
  const pies = (res?.types ?? []).filter(isPie).map((t) => pieOf(t, res?.resources ?? [], core.cabinets));
  const cabinetRes = (res?.resources ?? []).filter((r) => r.cabinet_id && !isPie(typeById.get(r.type_id)) && (cabinetId ? r.cabinet_id === cabinetId : true));

  return (
    <div className="fr-wrap">
      <style>{DASH_CSS}</style>
      <DirectiveDeepLink onId={onDeepId} />
      <ParamDeepLink name="resources" onValue={flashResourcesBlock} />
      <header className="flex items-center flex-wrap" style={{ gap: '4px 16px' }}>
        <span className="inline-flex items-center gap-1.5" style={{ fontSize: 14, fontWeight: 700, color: CK.inkSoft }}>
          <CalendarClock size={16} strokeWidth={1.5} aria-hidden style={{ color: CK.red }} />
          {scenarioLabel(crisis.scenario_at)}
        </span>
        {error && <p role="status" style={{ flexBasis: '100%', margin: 0, fontSize: 13, color: CK.danger }}>{error}</p>}
      </header>

      <div className="fr-grid">
        <div className="fr-col fr-col-l">
          <Card warm className="fr-fixed">
            <CardTitle icon={<MonitorPlay size={18} strokeWidth={1.5} />}>Your Room</CardTitle>
            {rooms === null ? <Skeleton h={80} r={12} /> : (
              <div className="grid" style={{ gap: 16 }}>
                {rooms.map((r) => <RoomRow key={r.cabinetId} room={r} showName={rooms.length > 1} />)}
              </div>
            )}
          </Card>

          <ChairWaitingCard directives={directives} />

          {(cabinetRes.length > 0 || pies.length > 0) && (
            <Card className="fr-pane fr-fixed">
              <CardTitle icon={<Boxes size={18} strokeWidth={1.5} />}>Cabinet Resources</CardTitle>
              <div id="resources" className="fr-body-cap">
                {pies.length > 0 && (
                  <div className="flex flex-wrap" style={{ gap: '14px 28px', marginBottom: cabinetRes.length ? 14 : 0 }}>
                    {pies.map((p) => (
                      <section key={p.type.id} aria-label={p.type.name} style={{ flex: '1 1 230px', minWidth: 0, maxWidth: 360 }}>
                        <span className="flex items-center" style={{ gap: 6, marginBottom: 6 }}>
                          <span style={{ color: CK.red, lineHeight: 0 }}>{resourceIcon(p.type.name, 17)}</span>
                          <b style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{p.type.name}</b>
                          {p.type.kind === 'land' && <FromMap />}
                        </span>
                        <span className="flex items-center" style={{ gap: 14 }}><SharePie pie={p} size={100} /><PieLegend pie={p} small /></span>
                      </section>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap" style={{ gap: '10px 22px' }}>
                  {cabinetRes.map((r) => {
                    const t = typeById.get(r.type_id);
                    const cab = !cabinetId && core.cabinets.length > 1 ? core.cabinets.find((c) => c.id === r.cabinet_id)?.name : null;
                    const word = `${t?.name ?? 'Resource'}${t?.unit ? ` (${t.unit})` : ''}`;
                    return (
                      <div key={r.id} className="flex items-center" style={{ gap: 8, minWidth: 0 }} aria-label={`${word}: ${Number(r.amount).toLocaleString()}${cab ? `, ${cab}` : ''}`}>
                        <span style={{ color: CK.red, lineHeight: 0 }}>{resourceIcon(t?.name ?? '', 20)}</span>
                        <b style={{ fontSize: 20, lineHeight: 1.05, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: CK.ink }}><Tick value={Number(r.amount).toLocaleString()} /></b>
                        <span style={{ fontSize: 12.5, fontWeight: 600, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{word}{cab ? ` · ${cab}` : ''}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          )}
        </div>

        <div className="fr-col">
          <Card warm className="fr-pane fr-grow">
            <CardTitle icon={<Newspaper size={18} strokeWidth={1.5} />}>Crisis News</CardTitle>
            <div className="fr-body"><CrisisNewsList news={news} cabinetId={cabinetId} /></div>
          </Card>
          <ChairMeetings />
        </div>
      </div>
    </div>
  );
}
