'use client';
// Gavelling Crisis: Statistics, a pop-up opened from the Command header. Round 3 (owner, 14 Dec 2026): ONE unified table for
// frontroom and backroom together. One row per character (picture, name, the delegate who plays them, the cabinet's emblem),
// the columns in two labelled groups (Frontroom: speaking time, speeches, motions raised and passed, room points; Backroom:
// directives sent, approved, success rate, average words) and ONE combined Impact score that blends the two halves
// (src/lib/crisis/impact.ts is the maths and the explanation; the character pop-up's Performance tab shows the same numbers).
// Sortable by any column (Impact first), a cabinet filter that is also the per-cabinet totals line, the top three marked.
// The second view, Staff, keeps how each backroomer is doing (open, answered, average reply, oldest waiting).

import { CharacterName } from '../character/CharacterProfileHost';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChartNoAxesColumn } from 'lucide-react';
import { HoverHint, InfoHint } from '@/components/HoverHint';
import { primeCrisisZone } from '@/lib/crisis/conferenceZone';
import { crisisError, type CrisisRef } from '@/lib/crisis/api';
import { useCrisisLive, useSingleFlight } from '@/lib/crisis/live';
import { IMPACT_HINT, percent, speakingLabel, type ImpactRow } from '@/lib/crisis/impact';
import { loadDirectiveStatRowsWithAuthors, type PointsRow } from '@/lib/crisis/points';
import { fmtPts } from '@/lib/crisis/performance';
import type { Cabinet, Character, Directive, Member } from '@/lib/crisis/types';
import { ROLE_LABEL } from '@/lib/crisis/types';
import { Avatar, Btn, CK, Segmented, Skeleton, waitLabel } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import CrisisDialog from '../delegate/CrisisDialog';
import { delegateLabel } from '../character/delegateName';
import { isGoneStatus } from '../character/SpareOffer';
import { OUT_COLOR, ROOM_COLOR } from './blendKit';
import { backroomStats, minutesLabel } from './commandData';
import { useImpact } from './useImpact';

type View = 'characters' | 'staff';
type SortKey = 'impact' | 'speaking' | 'speeches' | 'raised' | 'passed' | 'room' | 'sent' | 'approved' | 'success' | 'words';

interface Col { key: SortKey; label: string; group: 'front' | 'back' | null; w: number; get: (r: ImpactRow) => number | null; show: (r: ImpactRow) => string }

const dash = '–';
const COLS: Col[] = [
  { key: 'speaking', label: 'Speaking time', group: 'front', w: 100, get: (r) => r.front?.speakingSeconds ?? null, show: (r) => (r.front ? speakingLabel(r.front.speakingSeconds) : dash) },
  { key: 'speeches', label: 'Speeches', group: 'front', w: 84, get: (r) => r.front?.speeches ?? null, show: (r) => (r.front ? String(r.front.speeches) : dash) },
  { key: 'raised', label: 'Motions raised', group: 'front', w: 108, get: (r) => r.front?.motionsRaised ?? null, show: (r) => (r.front ? String(r.front.motionsRaised) : dash) },
  { key: 'passed', label: 'Motions passed', group: 'front', w: 112, get: (r) => r.front?.motionsPassed ?? null, show: (r) => (r.front ? String(r.front.motionsPassed) : dash) },
  { key: 'room', label: 'Room points', group: 'front', w: 100, get: (r) => r.front?.roomPoints ?? null, show: (r) => (r.front ? fmtPts(r.front.roomPoints) : dash) },
  { key: 'sent', label: 'Sent', group: 'back', w: 64, get: (r) => r.back.sent, show: (r) => String(r.back.sent) },
  { key: 'approved', label: 'Approved', group: 'back', w: 88, get: (r) => r.back.approved, show: (r) => String(r.back.approved) },
  { key: 'success', label: 'Success rate', group: 'back', w: 104, get: (r) => r.back.success, show: (r) => (r.back.success === null ? dash : percent(r.back.success)) },
  { key: 'words', label: 'Average words', group: 'back', w: 116, get: (r) => r.back.avgWords, show: (r) => (r.back.avgWords === null ? dash : String(r.back.avgWords)) },
];
const FRONT_COLS = COLS.filter((c) => c.group === 'front');
const BACK_COLS = COLS.filter((c) => c.group === 'back');

const MEDAL: Record<number, { bg: string; ink: string }> = {
  1: { bg: CK.gold, ink: CK.ink }, 2: { bg: '#DAD5CC', ink: CK.ink }, 3: { bg: '#E6BE93', ink: CK.ink },
};

/** A cabinet as its emblem in a disc of its colour (the name in a hint). */
function Emblem({ cab, size = 26, hint = true }: { cab: Cabinet; size?: number; hint?: boolean }) {
  const disc = cab.logo_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={cab.logo_url} alt={cab.name} width={size} height={size} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', display: 'block', background: '#FDFCF9', boxShadow: `0 0 0 2px ${cab.color}` }} />
  ) : (
    <span aria-label={cab.name} role="img" style={{ width: size, height: size, borderRadius: '50%', display: 'grid', placeItems: 'center', background: cab.color, color: '#FFF4E6', fontSize: Math.max(9, Math.round(size * 0.36)), fontWeight: 800 }}>
      {(cab.short_name || cab.name).slice(0, 2).toUpperCase()}
    </span>
  );
  return hint ? <HoverHint text={cab.name}><span style={{ display: 'inline-flex', flex: 'none' }}>{disc}</span></HoverHint> : <span style={{ display: 'inline-flex', flex: 'none' }}>{disc}</span>;
}

interface Totals { characters: number; seconds: number; sent: number; approved: number; partial: number; answered: number }
function totalsOf(rows: ImpactRow[]): Totals {
  return rows.reduce<Totals>((t, r) => ({
    characters: t.characters + 1,
    seconds: t.seconds + (r.front?.speakingSeconds ?? 0),
    sent: t.sent + r.back.sent, approved: t.approved + r.back.approved, partial: t.partial + r.back.partial, answered: t.answered + r.back.answered,
  }), { characters: 0, seconds: 0, sent: 0, approved: 0, partial: 0, answered: 0 });
}

/** One tile of the top line: a cabinet's emblem (or All) with its totals. A press filters the table to it, a second press clears. */
function CabinetTile({ on, onClick, cab, t }: { on: boolean; onClick: () => void; cab: Cabinet | null; t: Totals }) {
  const success = t.answered ? (t.approved + t.partial / 2) / t.answered : null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={cab ? `Show only ${cab.name}` : 'Show every cabinet'}
      className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.98] transition-transform"
      style={{
        gap: 9, padding: '6px 12px 6px 8px', borderRadius: 14, border: 0, cursor: 'pointer', fontFamily: CK.font, whiteSpace: 'nowrap',
        background: on ? CK.card : 'transparent', boxShadow: on ? `inset 0 0 0 1.5px ${cab?.color ?? CK.red}, ${CK.shadowSm}` : `inset 0 0 0 1px ${CK.hair}`,
      }}
    >
      {cab ? <Emblem cab={cab} size={28} hint={false} /> : <b style={{ width: 28, textAlign: 'center', fontSize: 13, color: CK.red }}>All</b>}
      <span className="inline-flex items-baseline" style={{ gap: 10, fontSize: 12.5, color: CK.inkSoft }}>
        <span><b style={{ color: CK.ink, fontSize: 14 }}>{t.characters}</b> {t.characters === 1 ? 'character' : 'characters'}</span>
        <span><b style={{ color: CK.ink, fontSize: 14 }}>{speakingLabel(t.seconds)}</b> speaking</span>
        <span><b style={{ color: CK.ink, fontSize: 14 }}>{t.sent}</b> sent</span>
        <span><b style={{ color: CK.ink, fontSize: 14 }}>{percent(success)}</b> success</span>
      </span>
    </button>
  );
}

function SortHead({ col, sort, dir, onSort, top }: { col: Col | { key: SortKey; label: string }; sort: SortKey; dir: 'asc' | 'desc'; onSort: (k: SortKey) => void; top: number }) {
  const on = sort === col.key;
  return (
    <th
      aria-sort={on ? (dir === 'desc' ? 'descending' : 'ascending') : 'none'}
      style={{ position: 'sticky', top, zIndex: 2, background: CK.surface, padding: 0, height: 30, textAlign: 'center', borderBottom: `1px solid ${CK.hair}` }}
    >
      <button
        type="button"
        onClick={() => onSort(col.key)}
        className="inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
        style={{ gap: 3, width: '100%', height: '100%', border: 0, background: 'transparent', cursor: 'pointer', fontFamily: CK.font, fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', color: on ? CK.red : CK.inkSoft }}
      >
        {col.label}
        {on && (dir === 'desc' ? <ArrowDown size={13} strokeWidth={1.8} aria-hidden /> : <ArrowUp size={13} strokeWidth={1.8} aria-hidden />)}
      </button>
    </th>
  );
}

function CharacterTable({ rows, cabinets, members, sort, dir, onSort }: {
  rows: ImpactRow[]; cabinets: Map<string, Cabinet>; members: Member[]; sort: SortKey; dir: 'asc' | 'desc'; onSort: (k: SortKey) => void;
}) {
  const H1 = 28;
  const groupHead = (label: string, color: string, span: number) => (
    <th colSpan={span} style={{ position: 'sticky', top: 0, zIndex: 2, background: CK.surface, height: H1, padding: 0, textAlign: 'center' }}>
      <span className="inline-flex items-center" style={{ gap: 7, fontSize: 13, fontWeight: 800, color }}>
        <span aria-hidden style={{ width: 9, height: 9, borderRadius: '50%', background: color }} />{label}
      </span>
    </th>
  );
  return (
    <table style={{ width: '100%', minWidth: 1130, borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', fontFamily: CK.font }}>
      <colgroup>
        <col style={{ width: 44 }} /><col style={{ width: 214 }} /><col style={{ width: 92 }} />
        {COLS.map((c) => <col key={c.key} style={{ width: c.w }} />)}
      </colgroup>
      <thead>
        <tr>
          <th colSpan={3} style={{ position: 'sticky', top: 0, zIndex: 2, background: CK.surface, height: H1, padding: 0 }} />
          {groupHead('Frontroom', ROOM_COLOR, FRONT_COLS.length)}
          {groupHead('Backroom', OUT_COLOR, BACK_COLS.length)}
        </tr>
        <tr>
          <th style={{ position: 'sticky', top: H1, zIndex: 2, background: CK.surface, borderBottom: `1px solid ${CK.hair}`, fontSize: 12.5, fontWeight: 700, color: CK.inkSoft }}>#</th>
          <th style={{ position: 'sticky', top: H1, left: 0, zIndex: 3, background: CK.surface, borderBottom: `1px solid ${CK.hair}`, textAlign: 'left', paddingLeft: 4, fontSize: 12.5, fontWeight: 700, color: CK.inkSoft }}>Character</th>
          <th aria-sort={sort === 'impact' ? (dir === 'desc' ? 'descending' : 'ascending') : 'none'} style={{ position: 'sticky', top: H1, zIndex: 2, background: CK.surface, padding: 0, borderBottom: `1px solid ${CK.hair}` }}>
            <span className="inline-flex items-center justify-center" style={{ gap: 2, width: '100%', height: 30 }}>
              <button type="button" onClick={() => onSort('impact')}
                className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                style={{ gap: 3, border: 0, background: 'transparent', cursor: 'pointer', fontFamily: CK.font, fontSize: 12.5, fontWeight: 800, color: sort === 'impact' ? CK.red : CK.inkSoft }}>
                Impact
                {sort === 'impact' && (dir === 'desc' ? <ArrowDown size={13} strokeWidth={1.8} aria-hidden /> : <ArrowUp size={13} strokeWidth={1.8} aria-hidden />)}
              </button>
              <InfoHint label="How Impact is worked out" text={IMPACT_HINT} />
            </span>
          </th>
          {COLS.map((c) => <SortHead key={c.key} col={c} sort={sort} dir={dir} onSort={onSort} top={H1} />)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const c = r.character;
          const cab = c.cabinet_id ? cabinets.get(c.cabinet_id) : undefined;
          const player = members.find((m) => m.role === 'delegate' && m.character_id === c.id);
          const who = player ? delegateLabel(player, c) : null;
          const gone = isGoneStatus(c.status);
          const medal = MEDAL[r.rank];
          return (
            <tr key={c.id}>
              <td style={{ textAlign: 'center', borderTop: `1px solid ${CK.hair}`, padding: '7px 0' }}>
                <b aria-label={`Rank ${r.rank}`} style={{
                  display: 'inline-grid', placeItems: 'center', width: 26, height: 26, borderRadius: '50%', fontSize: 13, fontWeight: 800, fontVariantNumeric: 'tabular-nums',
                  background: medal?.bg ?? 'transparent', color: medal?.ink ?? CK.muted,
                }}>{r.rank}</b>
              </td>
              {/* On a phone the table scrolls sideways: the name stays in view. */}
              <td style={{ position: 'sticky', left: 0, zIndex: 1, background: CK.surface, borderTop: `1px solid ${CK.hair}`, padding: '7px 6px 7px 4px' }}>
                <span className="flex items-center" style={{ gap: 10 }}>
                  <span style={{ position: 'relative', display: 'inline-flex', flex: 'none' }}>
                    <Avatar name={c.name} src={c.picture_url} size={40} color={cab?.color ?? CK.red} style={gone ? { filter: 'grayscale(1)', opacity: 0.7 } : undefined} />
                    {cab && <span style={{ position: 'absolute', right: -5, bottom: -5, lineHeight: 0 }}><Emblem cab={cab} size={20} /></span>}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: 14, color: CK.ink, overflowWrap: 'anywhere' }}><CharacterName id={c.id} name={c.name} /></b>
                    <span style={{ display: 'block', fontSize: 12, color: player ? CK.inkSoft : CK.muted, overflowWrap: 'anywhere' }}>{player ? (who ?? 'Name not set') : 'Nobody plays'}</span>
                  </span>
                </span>
              </td>
              <td style={{ borderTop: `1px solid ${CK.hair}`, padding: '7px 10px', textAlign: 'center' }}>
                <b style={{ display: 'block', fontSize: 20, lineHeight: 1, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: CK.red }}>{r.impact}</b>
                <span aria-hidden style={{ display: 'block', height: 4, borderRadius: 2, background: 'rgba(27,56,40,0.09)', marginTop: 5, overflow: 'hidden' }}>
                  <span style={{ display: 'block', height: '100%', width: `${r.impact}%`, background: CK.red, borderRadius: 2 }} />
                </span>
              </td>
              {COLS.map((col) => (
                <td key={col.key} style={{ borderTop: `1px solid ${CK.hair}`, padding: '7px 4px', textAlign: 'center', fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: col.show(r) === dash ? CK.muted : CK.ink }}>
                  {col.show(r)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// ─────────── Staff ───────────

/** A big number with the word beside it. */
function Stat({ n, word, color, width = 104 }: { n: number | string; word: string; color?: string; width?: number }) {
  return (
    <span className="inline-flex items-baseline" style={{ gap: 5, minWidth: width, whiteSpace: 'nowrap' }}>
      <b style={{ fontSize: 22, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: color ?? CK.ink }}>{n}</b>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: CK.inkSoft }}>{word}</span>
    </span>
  );
}

function StaffRow({ name, sub, src, children }: { name: string; sub?: string; src: string | null; children: React.ReactNode }) {
  return (
    <li className="flex items-center flex-wrap" style={{ gap: '8px 14px', padding: '10px 0', borderTop: `1px solid ${CK.hair}` }}>
      <span className="flex items-center" style={{ gap: 10, flex: '1 1 190px', minWidth: 0 }}>
        <Avatar name={name} src={src} size={38} color={CK.forest2} />
        <span style={{ minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 14, color: CK.ink, overflowWrap: 'anywhere' }}>{name}</b>
          {sub && <span style={{ display: 'block', fontSize: 12, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{sub}</span>}
        </span>
      </span>
      <span className="flex flex-wrap items-baseline" style={{ gap: '6px 14px', flex: '2 1 380px' }}>{children}</span>
    </li>
  );
}

export function StatsButton({ onClick }: { onClick: () => void }) {
  return <Btn tone="ghost" size="sm" icon={<ChartNoAxesColumn size={14} strokeWidth={1.5} aria-hidden />} onClick={onClick}>Statistics</Btn>;
}

/** Every directive of the crisis in light columns, read in the database (never a capped list), kept live. null until first read. */
function useStatRows(ref: CrisisRef, enabled: boolean): { rows: PointsRow[] | null; error: string | null } {
  const [rows, setRows] = useState<PointsRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const readRows = useCallback(async () => {
    try { await primeCrisisZone(ref); setRows(await loadDirectiveStatRowsWithAuthors(ref)); setError(null); }
    catch (e) { setError(crisisError(e, 'Could not load the statistics.')); }
  }, [ref]);
  const read = useSingleFlight(readRows);
  useEffect(() => {
    if (!enabled) return;
    const t = window.setTimeout(() => { void read(); }, 0);
    return () => window.clearTimeout(t);
  }, [read, enabled]);
  useCrisisLive(enabled ? ref.id : null, ['crisis_directives'], useCallback(() => { void read(); }, [read]));
  return { rows, error };
}

export default function StatsDialog({ directives, members, characters, cabinets, now, onClose }: {
  directives: Directive[] | null; members: Member[]; characters: Character[]; cabinets: Cabinet[]; now: number; onClose: () => void;
}) {
  const [view, setView] = useState<View>('characters');
  const [sort, setSort] = useState<SortKey>('impact');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [cab, setCab] = useState<string | null>(null);
  const { ref } = useCrisis();
  const impact = useImpact(ref, cabinets, characters, members, true);
  const { rows: staffRows, error: rowsError } = useStatRows(ref, view === 'staff');
  const back = useMemo(() => (directives && staffRows ? backroomStats(members, directives, staffRows, now) : null), [members, directives, staffRows, now]);
  const cabById = useMemo(() => new Map(cabinets.map((c) => [c.id, c])), [cabinets]);

  const onSort = (k: SortKey) => {
    if (k === sort) setDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else { setSort(k); setDir('desc'); }
  };
  const shown = useMemo(() => {
    const list = cab ? impact.rows.filter((r) => r.character.cabinet_id === cab) : impact.rows;
    const col = COLS.find((c) => c.key === sort);
    const val = (r: ImpactRow): number | null => (sort === 'impact' ? r.impact : col ? col.get(r) : r.impact);
    const sign = dir === 'desc' ? -1 : 1;
    return [...list].sort((a, b) => {
      const x = val(a); const y = val(b);
      if (x === null && y === null) return a.rank - b.rank;
      if (x === null) return 1;
      if (y === null) return -1;
      return (x - y) * sign || a.rank - b.rank || a.character.name.localeCompare(b.character.name);
    });
  }, [impact.rows, cab, sort, dir]);
  const cabinetsWithRows = useMemo(() => cabinets.filter((c) => impact.rows.some((r) => r.character.cabinet_id === c.id)), [cabinets, impact.rows]);

  return (
    <CrisisDialog title="Statistics" onClose={onClose} width={1200} flush step={view}>
      <div className="flex flex-col" style={{ height: 'min(720px, calc(100dvh - 128px))', minHeight: 320 }}>
        <div className="flex items-center flex-wrap" style={{ gap: '8px 12px', padding: '12px 18px 8px', flex: 'none' }}>
          <Segmented<View> ariaLabel="Statistics view" value={view} onChange={setView} options={[{ value: 'characters', label: 'Characters' }, { value: 'staff', label: 'Staff' }]} />
          {view === 'characters' && impact.ready && (
            <div className="flex flex-wrap" style={{ gap: 8 }}>
              <CabinetTile on={cab === null} onClick={() => setCab(null)} cab={null} t={totalsOf(impact.rows)} />
              {cabinetsWithRows.map((c) => (
                <CabinetTile key={c.id} on={cab === c.id} onClick={() => setCab(cab === c.id ? null : c.id)} cab={c} t={totalsOf(impact.rows.filter((r) => r.character.cabinet_id === c.id))} />
              ))}
            </div>
          )}
        </div>
        {view === 'characters' && impact.ready && !impact.roomsRead && (
          <p role="status" style={{ margin: 0, padding: '0 18px 6px', fontSize: 12.5, color: CK.danger, flex: 'none' }}>Could not read the committee rooms, so Impact counts the backroom only for now.</p>
        )}
        {rowsError && view === 'staff' && <p role="status" style={{ margin: 0, padding: '0 18px 6px', fontSize: 13, color: CK.danger, flex: 'none' }}>{rowsError}</p>}

        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: view === 'staff' ? '0 18px 18px' : '0 12px 12px' }}>
          {view === 'characters' ? (
            !impact.ready ? <div className="flex flex-col" style={{ gap: 8, padding: '0 6px' }}><Skeleton h={52} /><Skeleton h={52} /><Skeleton h={52} /></div>
            : shown.length === 0 ? <p style={{ margin: '12px 6px 0', fontSize: 14, color: CK.inkSoft }}>No characters have played or sent a directive yet.</p>
            : <CharacterTable rows={shown} cabinets={cabById} members={members} sort={sort} dir={dir} onSort={onSort} />
          ) : (
            back === null ? <div className="flex flex-col" style={{ gap: 8 }}><Skeleton h={52} /><Skeleton h={52} /></div>
            : back.length === 0 ? <p style={{ margin: '12px 0 0', fontSize: 14, color: CK.inkSoft }}>No backroomers yet.</p>
            : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {back.map((s) => (
                  <StaffRow key={s.member.id} name={s.member.display_name} sub={ROLE_LABEL[s.member.role]} src={s.member.picture_url}>
                    <Stat n={s.open} word="open" color={s.open >= 4 ? CK.red : CK.ink} />
                    <Stat n={s.writing} word="being written" color={s.writing ? CK.forest2 : undefined} width={134} />
                    <Stat n={s.answeredToday} word="answered today" width={150} />
                    <Stat n={s.answered} word="answered" />
                    <Stat n={s.avgReplyMin === null ? 'None' : minutesLabel(s.avgReplyMin)} word="average reply" width={150} />
                    <Stat n={s.oldestWaiting ? waitLabel(s.oldestWaiting, now) : 'None'} word="oldest waiting" width={130} />
                  </StaffRow>
                ))}
              </ul>
            )
          )}
        </div>
      </div>
    </CrisisDialog>
  );
}
