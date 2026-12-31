'use client';
// Gavelling Crisis: the Meetings board for the crisis team and the chairs (Peter, 28 Dec 2026: "pretty much perfect. Make sure that
// you also build it to look similar on the chair page"). Left: the request that has waited longest, big, and the others as rows. Middle:
// what is running, with its clock, and what is approved. Right: the history, always open. With at most one request and nothing approved
// it is two columns. The crisis team decides; a chair sees the same board without those buttons and may run a clock.

import { useState, type ReactNode } from 'react';
import { Ban, CalendarCheck, CalendarClock, Check, CircleCheck, ClipboardCheck, Clock, History, Hourglass, MessageCircle, Pause, PencilLine, Play, RotateCcw, Square, Timer, X, XCircle, type LucideIcon } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, type CrisisRef } from '@/lib/crisis/api';
import { useMeetingNow } from '@/lib/crisis/meetingClockStore';
import { clockText, meetingInProgress, meetingPaused, meetingRunning, meetingSeconds } from '@/lib/crisis/meetings';
import type { Cabinet, Meeting, MeetingStatus, Member } from '@/lib/crisis/types';
import { Avatar, Btn, Card, CK, agoLabel, fieldStyle } from '../../crisisKit';
import { CharacterName } from '../character/CharacterProfileHost';
import { cabinetColor, hasWhen, requesterName, whenText, type Person } from './meetingKit';
import { decideMeetingChecked, MEETING_ALREADY_DECIDED } from './decide';
import { useClockPress } from './MeetingClock';
import { MB_CSS } from './meetingBoardCss';

/** Everything a card needs to know, passed down whole. */
export interface MeetingDesk {
  refx: CrisisRef; people: Map<string, Person>; cabinets: Cabinet[]; members: Member[]; now: number;
  /** The crisis team approves, declines, marks as held and writes what was agreed. */
  canAct: boolean;
  /** The crisis team and chairs run a meeting's clock. */
  canClock: (m: Meeting) => boolean;
  onChanged: () => void;
}

const btnMid = { justifyContent: 'center' } as const;
const by = (a: string | null | undefined) => Date.parse(a ?? '') || 0;

// ─────────── Small pieces ───────────

/** Overlapping portraits at any CSS size, five at most (everyone is named in the text). */
function Faces({ ids, desk, size, lap = 0.18 }: { ids: string[]; desk: MeetingDesk; size: string; lap?: number }) {
  const shown = ids.slice(0, 5);
  return (
    <span className="inline-flex" style={{ flex: 'none', lineHeight: 0 }}>
      {shown.map((id, i) => {
        const p = desk.people.get(id);
        return (
          <span key={id} style={{ marginLeft: i === 0 ? 0 : `calc(${size} * -${lap})`, position: 'relative', zIndex: shown.length - i }}>
            <Avatar name={p?.name ?? '?'} src={p?.picture_url} color={cabinetColor(desk.cabinets, p?.cabinet_id ?? null)}
              style={{ width: size, height: size, fontSize: `calc(${size} * 0.34)`, border: 0, boxShadow: '0 0 0 3px #fff, 0 5px 14px rgba(27,56,40,0.2)' }} />
          </span>
        );
      })}
    </span>
  );
}
const lapFor = (n: number) => (n > 2 ? 0.34 : 0.2);

/** "A, B and C"; each name opens that character. */
function Names({ ids, desk }: { ids: string[]; desk: MeetingDesk }) {
  return (
    <>
      {ids.map((id, i) => (
        <span key={id}>{i === 0 ? '' : i === ids.length - 1 ? ' and ' : ' '}<span style={{ display: 'inline-block', maxWidth: '100%' }}><CharacterName id={id} name={desk.people.get(id)?.name ?? 'Unknown'} />{i < ids.length - 2 ? ',' : ''}</span></span>
      ))}
    </>
  );
}

function Head({ Icon, color, title, n, light, right }: { Icon: LucideIcon; color: string; title: string; n?: number; light?: boolean; right?: ReactNode }) {
  return (
    <div className="flex items-center flex-wrap" style={{ gap: '4px 10px', justifyContent: 'space-between' }}>
      <h2 className="flex items-center" style={{ margin: 0, gap: 9, fontSize: 17.5, fontWeight: 800, lineHeight: 1.2, color: light ? '#FFF4E6' : CK.ink }}>
        <Icon size={20} strokeWidth={1.6} aria-hidden style={{ color, flex: 'none' }} />{title}
        {n !== undefined && <b style={{ fontSize: 25, lineHeight: 1, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color }}>{n}</b>}
      </h2>
      {right}
    </div>
  );
}

function Bit({ Icon, children, size = 14 }: { Icon: LucideIcon; children: ReactNode; size?: number }) {
  return <span className="inline-flex items-start" style={{ gap: 5, minWidth: 0, overflowWrap: 'anywhere' }}><Icon size={size} strokeWidth={1.7} aria-hidden style={{ color: CK.red, flex: 'none', marginTop: 1 }} /><span>{children}</span></span>;
}

function BigFact({ Icon, label, children, hint }: { Icon: LucideIcon; label: string; children: ReactNode; /** Keeps the label's words when the short form drops it. */ hint?: boolean }) {
  return (
    <span className="flex items-center" style={{ gap: 9, minWidth: 0 }}>
      <Icon size={24} strokeWidth={1.6} aria-hidden style={{ color: CK.red, flex: 'none' }} />
      <span style={{ minWidth: 0 }}>
        <span className="mb-fact-label" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: CK.muted, lineHeight: 1.25 }}>{label}</span>
        <b style={{ display: 'block', fontSize: 'var(--ff)', fontWeight: 800, lineHeight: 1.25, color: CK.ink, overflowWrap: 'anywhere' }}>{hint && <span className="mb-fact-short">Asked by </span>}{children}</b>
      </span>
    </span>
  );
}

const nameStyle = { margin: 0, fontSize: 15.5, fontWeight: 800, lineHeight: 1.25, color: CK.ink, overflowWrap: 'anywhere' } as const;
const whyStyle = { margin: 0, fontSize: 13.5, lineHeight: 1.4, color: CK.inkSoft, overflowWrap: 'anywhere' } as const;

function StaffNote({ m }: { m: Meeting }) {
  if (!m.staff_note?.trim()) return null;
  return <p style={{ ...whyStyle, fontSize: 13 }}><b>Note to the delegates: </b>{m.staff_note}</p>;
}

// ─────────── Deciding ───────────

type FormKind = 'decline' | 'held' | 'agreed';
interface Draft { kind: FormKind; note: string }
export interface Drafts { get: (id: string) => Draft | undefined; set: (id: string, d: Draft | null) => void }

/** Half-written notes live on the board, not in a card: when another person's decision moves a card, its note stays. */
export function useDrafts(): Drafts {
  const [all, setAll] = useState<Record<string, Draft>>({});
  return {
    get: (id) => all[id],
    set: (id, d) => setAll((prev) => { const next = { ...prev }; if (d) next[id] = d; else delete next[id]; return next; }),
  };
}

function useDecision(m: Meeting, desk: MeetingDesk, drafts: Drafts) {
  const [busy, setBusy] = useState(false);
  const act = async (status: MeetingStatus, staffNote: string | null, outcome: string | null, ok: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const landed = await decideMeetingChecked(desk.refx, m.id, status, staffNote, outcome);
      if (landed) notifyOk(ok, 'crisis-meeting');
      else notifyErr(MEETING_ALREADY_DECIDED, 'crisis-meeting');
      drafts.set(m.id, null);
      desk.onChanged();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not save that meeting decision.'), 'crisis-meeting');
    } finally { setBusy(false); }
  };
  return { busy, act, draft: drafts.get(m.id), open: (kind: FormKind, note = '') => drafts.set(m.id, { kind, note }) };
}
type Decision = ReturnType<typeof useDecision>;

/** The note asked for in place: with a no, with "Mark as held", or when what was agreed changes. */
function NoteForm({ m, d, drafts }: { m: Meeting; d: Decision; drafts: Drafts }) {
  if (!d.draft) return null;
  const { kind, note } = d.draft;
  const cancel = m.status === 'approved';
  const save = () => (kind === 'decline'
    ? d.act(cancel ? 'cancelled' : 'declined', note, null, cancel ? 'Meeting cancelled' : 'Meeting declined')
    : d.act('held', null, kind === 'agreed' ? note.trim() : note, kind === 'agreed' ? 'Saved' : 'Marked as held'));
  return (
    <div className="flex flex-col" style={{ gap: 8, width: '100%' }}>
      <textarea
        autoFocus value={note} onChange={(e) => drafts.set(m.id, { kind, note: e.target.value })} rows={2} maxLength={500}
        style={{ ...fieldStyle, resize: 'vertical', width: '100%' }}
        aria-label={kind === 'decline' ? 'Note to the delegates' : 'What was agreed'}
        placeholder={kind === 'decline' ? 'Note to the delegates (optional)' : 'What was agreed (only the crisis team sees this)'}
      />
      <div className="flex flex-wrap" style={{ gap: 8 }}>
        {kind === 'decline'
          ? <Btn tone="red" icon={<X size={15} strokeWidth={1.7} aria-hidden />} disabled={d.busy} onClick={() => void save()}>{cancel ? 'Cancel meeting' : 'Decline meeting'}</Btn>
          : <Btn tone="green" icon={<ClipboardCheck size={15} strokeWidth={1.7} aria-hidden />} disabled={d.busy} onClick={() => void save()}>{kind === 'agreed' ? 'Save' : 'Save as held'}</Btn>}
        <Btn tone="ghost" disabled={d.busy} onClick={() => drafts.set(m.id, null)}>Back</Btn>
      </div>
    </div>
  );
}

const approve = (d: Decision) => void d.act('approved', null, null, 'Meeting approved');

// ─────────── Waiting for a decision ───────────

/** The request that has waited longest. `n` is how many wait in all. */
function WaitingHero({ m, n, desk, drafts }: { m: Meeting; n: number; desk: MeetingDesk; drafts: Drafts }) {
  const d = useDecision(m, desk, drafts);
  const count = Math.min(5, m.character_ids.length);
  const lap = lapFor(count);
  // The widest a portrait may be so the whole row fits the card.
  const fit = 86 / (1 + (count - 1) * (1 - lap));
  const face = count > 2 ? `calc(var(--f) * ${count > 3 ? 0.72 : 0.86})` : 'var(--f)';
  return (
    <Card className="mb-hero" style={{ padding: 0, ['--fw' as string]: `${fit.toFixed(1)}cqw` }}>
      <div data-meeting-id={m.id} data-tall={n === 1 || undefined} className="mb-hero-in" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, borderRadius: 22 }}>
        <div className="mb-hero-band">
          <Head Icon={Hourglass} color={CK.gold} title="Waiting for a Decision" n={n} light
            right={<span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,232,214,0.92)' }}>Asked {agoLabel(m.created_at, desk.now)}</span>} />
        </div>
        <div className="mb-hero-faces"><Faces ids={m.character_ids} desk={desk} size={face} lap={lap} /></div>
        <div className="mb-hero-body" style={{ textAlign: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 'var(--nf)', lineHeight: 1.2, fontWeight: 800, letterSpacing: '-0.01em', color: CK.ink, textWrap: 'balance', overflowWrap: 'anywhere' }}><Names ids={m.character_ids} desk={desk} /></h3>
            <p style={{ margin: '8px auto 0', maxWidth: 620, fontSize: m.intention.length > 220 ? 'min(var(--qf), 16px)' : 'var(--qf)', lineHeight: 1.42, fontWeight: 500, color: CK.inkSoft, textWrap: 'balance', overflowWrap: 'anywhere' }}>{m.intention}</p>
          </div>
          <div className="mb-facts" style={{ textAlign: 'left' }}>
            <BigFact Icon={Timer} label="Length">{m.duration_minutes} min</BigFact>
            {hasWhen(m) && <BigFact Icon={CalendarClock} label="When">{whenText(m)}</BigFact>}
            <BigFact Icon={MessageCircle} label="Asked by" hint>{requesterName(m, desk.people, desk.members)}</BigFact>
          </div>
        </div>
        <div className="mb-hero-foot">
          {!desk.canAct ? (
            <p className="flex items-center justify-center" style={{ margin: 0, gap: 7, fontSize: 14, fontWeight: 700, color: CK.inkSoft }}><Hourglass size={16} strokeWidth={1.7} aria-hidden style={{ color: CK.red }} />A backroomer decides this</p>
          ) : d.draft ? <NoteForm m={m} d={d} drafts={drafts} /> : (
            <div className="flex" style={{ gap: 10 }}>
              <Btn tone="green" disabled={d.busy} icon={<Check size={20} strokeWidth={1.8} aria-hidden />} onClick={() => approve(d)} style={{ ...btnMid, flex: 2, height: 'var(--bh)', fontSize: 16.5, borderRadius: 14 }}>Approve</Btn>
              <Btn tone="danger" disabled={d.busy} icon={<X size={17} strokeWidth={1.8} aria-hidden />} onClick={() => d.open('decline')} style={{ ...btnMid, flex: 1, height: 'var(--bh)', fontSize: 15, borderRadius: 14 }}>Decline</Btn>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function WaitingRow({ m, desk, drafts }: { m: Meeting; desk: MeetingDesk; drafts: Drafts }) {
  const d = useDecision(m, desk, drafts);
  return (
    <Card style={{ padding: 0 }}>
      <div data-meeting-id={m.id} style={{ borderRadius: 22 }}>
        <div className="mb-row">
          <Faces ids={m.character_ids} desk={desk} size="54px" lap={lapFor(m.character_ids.length)} />
          <div className="flex flex-col" style={{ gap: 4, flex: '1 1 150px', minWidth: 0 }}>
            <h3 style={nameStyle}><Names ids={m.character_ids} desk={desk} /></h3>
            <p style={whyStyle}>{m.intention}</p>
            <div className="flex flex-wrap" style={{ gap: '3px 14px', fontSize: 12.5, fontWeight: 700, color: CK.inkSoft }}>
              <Bit Icon={Clock}>{requesterName(m, desk.people, desk.members)} asked {agoLabel(m.created_at, desk.now)}</Bit>
              {hasWhen(m) && <Bit Icon={CalendarClock}>{whenText(m)}</Bit>}
            </div>
          </div>
          <div className="mb-row-act">
            <b className="inline-flex items-center justify-center" style={{ gap: 5, fontSize: 13, color: CK.ink, whiteSpace: 'nowrap' }}><Timer size={15} strokeWidth={1.7} aria-hidden style={{ color: CK.red }} />{m.duration_minutes} min</b>
            {desk.canAct && !d.draft && (
              <>
                <Btn tone="green" disabled={d.busy} icon={<Check size={15} strokeWidth={1.8} aria-hidden />} onClick={() => approve(d)} style={{ ...btnMid, fontSize: 13 }}>Approve</Btn>
                <Btn tone="danger" disabled={d.busy} icon={<X size={15} strokeWidth={1.8} aria-hidden />} onClick={() => d.open('decline')} style={{ ...btnMid, fontSize: 13 }}>Decline</Btn>
              </>
            )}
          </div>
        </div>
        {desk.canAct && d.draft && <div style={{ padding: '0 16px 14px' }}><NoteForm m={m} d={d} drafts={drafts} /></div>}
      </div>
    </Card>
  );
}

// ─────────── Approved and running ───────────

const quiet = { ...btnMid, flex: '1 1 auto', background: 'transparent', boxShadow: 'none', color: CK.inkSoft, fontSize: 13, padding: '7px 6px' } as const;

/** A meeting that is happening now: the clock is the biggest thing on the card. */
export function RunningCard({ m, desk, drafts, head, first, plain }: {
  m: Meeting; desk: MeetingDesk; drafts: Drafts; head?: ReactNode; first?: boolean;
  /** Inside another card (the chair's front room). */
  plain?: boolean;
}) {
  const d = useDecision(m, desk, drafts);
  const press = useClockPress(m, desk.refx, desk.onChanged);
  const paused = meetingPaused(m);
  const nowMs = useMeetingNow(meetingRunning(m));
  const secs = meetingSeconds(m, nowMs) ?? 0;
  const planned = m.duration_minutes * 60;
  const over = secs > planned;
  const color = over ? CK.danger : secs >= planned * 0.85 ? CK.warn : CK.ok;
  const ids = m.character_ids;
  return (
    <section data-meeting-id={m.id} className={`mb-run${first ? ' mb-run-first' : ''}${plain ? ' mb-run-plain' : ''}`} style={{ background: 'linear-gradient(180deg, #FBEDE7 0%, #FFFFFF 62%)', borderRadius: 22, boxShadow: plain ? CK.shadowSm : CK.shadow, minWidth: 0, color: CK.ink }}>
      {head}
      <div>
        <p className="flex items-baseline flex-wrap" style={{ margin: 0, gap: '2px 12px' }}>
          <b role="timer" aria-label={`Meeting ${paused ? 'paused at' : 'running for'} ${clockText(secs)}`} className="mb-clock" style={{ lineHeight: 0.98, fontWeight: 800, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums', color }}>{clockText(secs)}</b>
          <span style={{ fontSize: 18, fontWeight: 700, color: CK.inkSoft }}>of {clockText(planned)}</span>
          {over && <span style={{ fontSize: 14, fontWeight: 800, color: CK.danger }}>{clockText(secs - planned)} over</span>}
          {paused && <span className="inline-flex items-center" style={{ gap: 5, fontSize: 14, fontWeight: 800, color: CK.goldDeep }}><Pause size={15} strokeWidth={1.8} aria-hidden />Paused</span>}
        </p>
        <div aria-hidden style={{ marginTop: 10, height: 9, borderRadius: 5, background: 'rgba(27,56,40,0.1)', overflow: 'hidden' }}>
          <div className="cm-grow" style={{ width: '100%', height: '100%', borderRadius: 5, background: color, transform: `scaleX(${planned > 0 ? Math.min(1, secs / planned) : 1})` }} />
        </div>
      </div>
      <div className="flex items-center flex-wrap" style={{ gap: '10px 16px' }}>
        <Faces ids={ids} desk={desk} size={ids.length > 2 || plain ? '58px' : 'clamp(62px, 20cqw, 126px)'} lap={lapFor(ids.length)} />
        <div className="flex flex-col" style={{ gap: 3, flex: '1 1 170px', minWidth: 0 }}>
          <span style={{ fontSize: 12.5, fontWeight: 800, color: CK.red }}>In the room</span>
          <h3 style={{ ...nameStyle, fontSize: 'clamp(16px, 3.6cqw, 21px)' }}><Names ids={ids} desk={desk} /></h3>
          <p style={whyStyle}>{m.intention}</p>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: CK.muted }}>{requesterName(m, desk.people, desk.members)} asked {agoLabel(m.created_at, desk.now)}</span>
        </div>
      </div>
      <StaffNote m={m} />
      {d.draft && desk.canAct ? <NoteForm m={m} d={d} drafts={drafts} /> : (desk.canClock(m) || desk.canAct) && (
        <div>
          {desk.canClock(m) && (
            <div className="flex flex-wrap" style={{ gap: 8 }}>
              <Btn tone="red" disabled={press.busy} icon={<Square size={16} strokeWidth={1.7} aria-hidden />} onClick={() => press.act('stop', 'Meeting stopped')} style={{ ...btnMid, flex: '1 1 54%', height: 44, fontSize: 14.5 }}>Stop meeting</Btn>
              {paused
                ? <Btn tone="green" disabled={press.busy} icon={<Play size={16} strokeWidth={1.7} aria-hidden />} onClick={() => press.act('resume', 'Meeting resumed')} style={{ ...btnMid, flex: '1 1 38%', height: 44, fontSize: 14.5 }}>Resume</Btn>
                : <Btn tone="ghost" disabled={press.busy} icon={<Pause size={16} strokeWidth={1.7} aria-hidden />} onClick={() => press.act('pause', 'Meeting paused')} style={{ ...btnMid, flex: '1 1 38%', height: 44, fontSize: 14.5 }}>Pause</Btn>}
            </div>
          )}
          <div className="flex flex-wrap" style={{ gap: 4, marginTop: 6 }}>
            {desk.canClock(m) && <Btn tone="ghost" disabled={press.busy} icon={<RotateCcw size={15} strokeWidth={1.6} aria-hidden />} onClick={() => press.act('reset', 'Clock reset')} style={quiet}>Reset</Btn>}
            {desk.canAct && <Btn tone="ghost" icon={<ClipboardCheck size={15} strokeWidth={1.6} aria-hidden />} onClick={() => d.open('held')} style={quiet}>Mark as held</Btn>}
            {desk.canAct && <Btn tone="ghost" icon={<X size={15} strokeWidth={1.6} aria-hidden />} onClick={() => d.open('decline')} style={quiet}>Cancel meeting</Btn>}
          </div>
        </div>
      )}
    </section>
  );
}

/** Approved: not started yet, or stopped and waiting to be marked as held. */
export function ReadyCard({ m, desk, drafts, head, plain }: { m: Meeting; desk: MeetingDesk; drafts: Drafts; head?: ReactNode; plain?: boolean }) {
  const d = useDecision(m, desk, drafts);
  const press = useClockPress(m, desk.refx, desk.onChanged);
  const lasted = m.started_at && m.ended_at ? meetingSeconds(m, 0) : null;
  const small = { ...btnMid, flex: '1 1 auto', fontSize: 12.5, height: 36, padding: '0 7px', gap: 5 } as const;
  const heldBtn = <Btn tone={lasted !== null ? 'green' : 'ghost'} icon={<ClipboardCheck size={15} strokeWidth={1.7} aria-hidden />} onClick={() => d.open('held')} style={small}>Mark as held</Btn>;
  return (
    <section data-meeting-id={m.id} className="flex flex-col" style={{ gap: 12, padding: '14px 16px', background: CK.card, borderRadius: 22, boxShadow: plain ? CK.shadowSm : CK.shadow, minWidth: 0, color: CK.ink }}>
      {head}
      <div className="flex items-center" style={{ gap: 13 }}>
        <Faces ids={m.character_ids} desk={desk} size="54px" lap={lapFor(m.character_ids.length)} />
        <div className="flex flex-col" style={{ gap: 3, flex: 1, minWidth: 0 }}>
          <div className="flex items-center flex-wrap" style={{ gap: '2px 10px', fontSize: 12.5, fontWeight: 800 }}>
            <span className="inline-flex items-center" style={{ gap: 6, color: CK.ok }}><CalendarCheck size={15} strokeWidth={1.7} aria-hidden />{lasted !== null ? `Stopped after ${clockText(lasted)}` : 'Approved, not started'}</span>
            <span className="inline-flex items-center" style={{ gap: 4, marginLeft: 'auto', whiteSpace: 'nowrap' }}><Timer size={15} strokeWidth={1.7} aria-hidden style={{ color: CK.red }} />{m.duration_minutes} min</span>
          </div>
          <h3 style={nameStyle}><Names ids={m.character_ids} desk={desk} /></h3>
          <p style={whyStyle}>{m.intention}</p>
          <div className="flex flex-wrap" style={{ gap: '2px 12px', fontSize: 12.5, fontWeight: 700, color: CK.muted }}>
            <span>{requesterName(m, desk.people, desk.members)} asked {agoLabel(m.created_at, desk.now)}</span>
            {hasWhen(m) && <Bit Icon={CalendarClock}>{whenText(m)}</Bit>}
          </div>
          <StaffNote m={m} />
        </div>
      </div>
      {d.draft && desk.canAct ? <NoteForm m={m} d={d} drafts={drafts} /> : (desk.canClock(m) || desk.canAct) && (
        <div className="flex flex-wrap" style={{ gap: 6 }}>
          {desk.canAct && lasted !== null && heldBtn}
          {desk.canClock(m) && <Btn tone={lasted !== null ? 'ghost' : 'green'} disabled={press.busy} icon={<Play size={15} strokeWidth={1.7} aria-hidden />} onClick={() => press.act('start', 'Meeting started')} style={small}>{lasted !== null ? 'Start again' : 'Start meeting'}</Btn>}
          {desk.canClock(m) && lasted !== null && <Btn tone="ghost" disabled={press.busy} icon={<RotateCcw size={15} strokeWidth={1.7} aria-hidden />} onClick={() => press.act('reset', 'Clock reset')} style={small}>Reset</Btn>}
          {desk.canAct && lasted === null && heldBtn}
          {desk.canAct && <Btn tone="danger" icon={<X size={15} strokeWidth={1.7} aria-hidden />} onClick={() => d.open('decline')} style={small}>Cancel meeting</Btn>}
        </div>
      )}
    </section>
  );
}

// ─────────── History ───────────

const END: Partial<Record<MeetingStatus, { word: string; Icon: LucideIcon; color: string }>> = {
  held: { word: 'Held', Icon: CircleCheck, color: CK.ok }, declined: { word: 'Declined', Icon: XCircle, color: CK.danger }, cancelled: { word: 'Cancelled', Icon: Ban, color: CK.muted },
};
const endAt = (m: Meeting) => m.ended_at ?? m.decided_at ?? m.updated_at;
const stamp = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
function lengthText(m: Meeting): string {
  const secs = m.status === 'held' && m.started_at && m.ended_at ? meetingSeconds(m, 0) : null;
  return secs !== null ? `${clockText(secs)} of ${m.duration_minutes} min` : `${m.duration_minutes} min`;
}

function EndLine({ m }: { m: Meeting }) {
  const e = END[m.status];
  if (!e) return null;
  return (
    <span className="flex flex-wrap" style={{ gap: '2px 10px', fontSize: 12.5, fontWeight: 700, color: CK.muted }}>
      <span className="inline-flex items-center" style={{ gap: 4, color: e.color, fontWeight: 800 }}><e.Icon size={15} strokeWidth={1.7} aria-hidden />{e.word}</span>
      <span>{stamp(endAt(m))}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{lengthText(m)}</span>
    </span>
  );
}

/** One past meeting. "What was agreed" is for the crisis team only: a chair reads why they met instead. */
function HistoryRow({ m, desk, drafts }: { m: Meeting; desk: MeetingDesk; drafts: Drafts }) {
  const d = useDecision(m, desk, drafts);
  const held = m.status === 'held';
  const agreed = held && desk.canAct ? m.outcome_note?.trim() : '';
  const note = held ? (agreed ? `Agreed: ${agreed}` : m.intention) : m.staff_note?.trim() || m.intention;
  return (
    <li data-meeting-id={m.id} style={{ listStyle: 'none', borderTop: `1px solid ${CK.hair}`, padding: '10px 4px 10px 3px' }}>
      <div className="flex items-center" style={{ gap: 12 }}>
        <Faces ids={m.character_ids.slice(0, 3)} desk={desk} size="42px" lap={m.character_ids.length > 2 ? 0.45 : 0.24} />
        <div className="flex flex-col" style={{ gap: 3, flex: 1, minWidth: 0 }}>
          <h3 style={{ ...nameStyle, fontSize: 14 }}><Names ids={m.character_ids} desk={desk} /></h3>
          {!d.draft && (
            <p style={{ ...whyStyle, fontSize: 13 }}>
              {note}{' '}
              {held && desk.canAct && (
                <button type="button" onClick={() => d.open('agreed', m.outcome_note ?? '')} aria-label={agreed ? 'Change what was agreed' : 'Add what was agreed'}
                  className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                  style={{ border: 0, background: 'transparent', padding: '0 0 0 3px', cursor: 'pointer', fontFamily: CK.font, fontSize: 13, fontWeight: 800, color: CK.forest, textDecoration: 'underline', textUnderlineOffset: 3, whiteSpace: 'nowrap' }}>
                  {agreed ? 'Change' : 'Add what was agreed'}
                </button>
              )}
            </p>
          )}
          <EndLine m={m} />
        </div>
      </div>
      {d.draft && <div style={{ marginTop: 10 }}><NoteForm m={m} d={d} drafts={drafts} /></div>}
    </li>
  );
}

/** The only past meeting so far, shown large so the page is not an empty column with one line in it. */
function HistoryOne({ m, desk, drafts }: { m: Meeting; desk: MeetingDesk; drafts: Drafts }) {
  const d = useDecision(m, desk, drafts);
  const held = m.status === 'held';
  const agreed = m.outcome_note?.trim();
  const ids = m.character_ids;
  return (
    <div data-meeting-id={m.id} className="mb-hist-one" style={{ borderRadius: 18 }}>
      <div className="flex flex-col items-center" style={{ gap: 11, textAlign: 'center' }}>
        <Faces ids={ids} desk={desk} size={ids.length > 2 ? 'calc(var(--hf) * 0.66)' : 'var(--hf)'} lap={lapFor(ids.length)} />
        <h3 style={{ ...nameStyle, fontSize: 19, textWrap: 'balance' }}><Names ids={ids} desk={desk} /></h3>
        <p style={{ ...whyStyle, fontSize: 15, textWrap: 'balance' }}>{held ? m.intention : m.staff_note?.trim() || m.intention}</p>
        <span className="flex justify-center"><EndLine m={m} /></span>
      </div>
      {held && desk.canAct && (
        <div className="flex flex-col" style={{ gap: 10, background: 'rgba(61,122,82,0.1)', borderRadius: 18, padding: '16px 18px' }}>
          <span className="inline-flex items-center" style={{ gap: 8, fontSize: 14, fontWeight: 800, color: CK.ok }}><ClipboardCheck size={18} strokeWidth={1.7} aria-hidden />What was agreed</span>
          {d.draft ? <NoteForm m={m} d={d} drafts={drafts} /> : (
            <>
              {agreed && <p style={{ margin: 0, fontSize: 'var(--ha)', lineHeight: 1.38, fontWeight: 700, color: CK.ink, textWrap: 'pretty', overflowWrap: 'anywhere' }}>{agreed}</p>}
              <div><Btn tone="ghost" icon={<PencilLine size={15} strokeWidth={1.7} aria-hidden />} onClick={() => d.open('agreed', m.outcome_note ?? '')}>{agreed ? 'Change what was agreed' : 'Add what was agreed'}</Btn></div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function HistoryCard({ list, desk, drafts }: { list: Meeting[]; desk: MeetingDesk; drafts: Drafts }) {
  const held = list.filter((m) => m.status === 'held').length;
  const one = list.length === 1;
  const n = (v: number, word: string, color: string) => <span style={{ fontSize: 13, fontWeight: 600, color: CK.inkSoft, whiteSpace: 'nowrap' }}><b style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums', color }}>{v}</b> {word}</span>;
  return (
    <Card className={one && desk.canAct && held === 1 ? 'mb-hist mb-hist-tall' : 'mb-hist'} style={{ padding: undefined }}>
      <div className="flex items-baseline flex-wrap" style={{ gap: '2px 14px' }}>
        <Head Icon={History} color={CK.ok} title="History" />
        {list.length > 0 && <>{n(held, 'held', CK.ok)}{n(list.length - held, 'declined or cancelled', CK.ink)}</>}
      </div>
      {list.length === 0 ? <p style={{ ...whyStyle, margin: '8px 0 10px' }}>Meetings that are over show here.</p>
        : one ? <HistoryOne m={list[0]} desk={desk} drafts={drafts} />
          : <ul className="mb-hist-list">{list.map((m) => <HistoryRow key={m.id} m={m} desk={desk} drafts={drafts} />)}</ul>}
    </Card>
  );
}

// ─────────── The board ───────────

/** Approved meetings in the order they matter: running first, then stopped, then the newest approval. */
export const approvedFirst = (list: Meeting[]) => list.filter((m) => m.status === 'approved')
  .sort((x, y) => Number(meetingInProgress(y)) - Number(meetingInProgress(x)) || by(y.decided_at ?? y.created_at) - by(x.decided_at ?? x.created_at));

export default function MeetingBoard({ meetings, desk }: { meetings: Meeting[]; desk: MeetingDesk }) {
  const drafts = useDrafts();
  // Staff and chairs have no "asking the others" stage (owner, 14 Dec 2026): such a request waits for a decision like any other.
  const waiting = meetings.filter((m) => m.status === 'pending' || m.status === 'awaiting_delegates').sort((x, y) => by(x.created_at) - by(y.created_at));
  const approved = approvedFirst(meetings);
  const past = meetings.filter((m) => m.status === 'held' || m.status === 'declined' || m.status === 'cancelled').sort((a, b) => by(endAt(b)) - by(endAt(a)));
  const running = approved.filter(meetingInProgress).length;

  const approvedHead = (
    <Head Icon={CalendarCheck} color={CK.ok} title="Approved and Running" n={approved.length}
      right={running > 0 ? <span style={{ fontSize: 13, fontWeight: 700, color: CK.inkSoft, whiteSpace: 'nowrap' }}>{running} running now</span> : undefined} />
  );
  const waitingCol = waiting.length > 0 ? (
    <>
      <WaitingHero key={waiting[0].id} m={waiting[0]} n={waiting.length} desk={desk} drafts={drafts} />
      {waiting.slice(1).map((m) => <WaitingRow key={m.id} m={m} desk={desk} drafts={drafts} />)}
    </>
  ) : (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ background: CK.redGrad, padding: '16px 22px' }}><Head Icon={Hourglass} color={CK.gold} title="Waiting for a Decision" n={0} light /></div>
      <p style={{ ...whyStyle, fontSize: 14, padding: '14px 22px 16px' }}>No requests are waiting.</p>
    </Card>
  );
  const approvedCol = approved.length > 0 ? approved.map((m, i) => (meetingInProgress(m)
    ? <RunningCard key={m.id} m={m} desk={desk} drafts={drafts} head={i === 0 ? approvedHead : undefined} first={i === 0} />
    : <ReadyCard key={m.id} m={m} desk={desk} drafts={drafts} head={i === 0 ? approvedHead : undefined} />)) : (
    <Card style={{ padding: '16px 22px' }}>{approvedHead}<p style={{ ...whyStyle, fontSize: 14, marginTop: 8 }}>No meetings are approved yet.</p></Card>
  );
  const history = <HistoryCard list={past} desk={desk} drafts={drafts} />;

  // Both sides busy: three columns. One side empty: it becomes a slim card over the history and the other side takes the room.
  const both = waiting.length > 0 && approved.length > 0;
  return (
    <div className={both ? 'mb mb-3' : 'mb mb-2'} style={{ fontFamily: CK.font }}>
      <style>{MB_CSS}</style>
      {both ? (
        <><div className="mb-col mb-one">{waitingCol}</div><div className="mb-col">{approvedCol}</div><div className="mb-col">{history}</div></>
      ) : waiting.length > 0 ? (
        <><div className="mb-col">{waitingCol}</div><div className="mb-col">{approvedCol}{history}</div></>
      ) : approved.length > 0 ? (
        <><div className="mb-col">{approvedCol}</div><div className="mb-col">{waitingCol}{history}</div></>
      ) : (
        <><div className="mb-col">{waitingCol}{approvedCol}</div><div className="mb-col">{history}</div></>
      )}
    </div>
  );
}
