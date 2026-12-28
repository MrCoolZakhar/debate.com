'use client';
// Gavelling Crisis: the Characters page. Characters grouped by cabinet (the cabinet's logo, name and colour
// editable in place by the Crisis Director). A character is its picture with no card, everyone the same size (Peter, 28 Dec 2026), as big
// as the window allows; the numbers slide in beside it on hover. A gone character whose delegate needs a new one comes first and shines a
// little: the crisis team presses the picture to give one. The others that are gone live in the Cemetery. Everyone who may see a character can open it: a click opens
// the character pop-up (profile, directives, performance). Editing follows the pop-up's rule: directors,
// and backroomers when "Edit characters" is on in Settings. Staff also see who plays each character (their name beneath) and, as a
// small picture over the top right corner, the backroomer who answers for it (round 2, 14 Dec 2026). The roster syncs by itself
// (SQL 061), so there is no refresh button. A delegate gets this same page with less: their own cabinet (names of the people
// who play), the other cabinets as the Crisis Director allows in Settings, no backroomer, no numbers, nothing to edit.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Camera, Check, Landmark, Plus, Settings, Skull, UserRound } from 'lucide-react';
import Portal from '@/components/Portal';
import ProfileLink from '@/components/ProfileLink';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { UserFacingError } from '@/lib/friendlyError';
import { formatSpeakingTime } from '@/lib/conferenceScoreboard';
import { crisisError, removeCabinet, saveCabinet, uploadCrisisPicture, type RemoveCabinetResult } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import type { Cabinet, Character, Member } from '@/lib/crisis/types';
import { Avatar, Btn, Card, CK, cabinetTint, fieldStyle } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import CharacterModal from '../character/CharacterModal';
import CharacterOwnerPicker from '../character/CharacterOwnerPicker';
import NewCharacterDialog from '../character/NewCharacterDialog';
import { isGoneStatus } from '../character/SpareOffer';
import { useCharacterStats, type CharacterStats } from '../character/useCharacterStats';
import CrisisDialog from '../delegate/CrisisDialog';
import GoneFix from '../character/GoneFix';
import { cabinetShares, cellW, useFigureSize } from '../character/useFigureSize';
import { STATUS_WORD, StatusIcon, mayEditCharacters, statusColor } from '../character/characterStatus';
import { delegateLabel } from '../character/delegateName';
import PageActions, { useActionsInBar } from '../PageBar';
import AddCabinetDialog from './AddCabinetDialog';
import { ConfirmInline } from './setupKit';

const SWATCHES = [
  { hex: '#8E2424', name: 'Crimson' }, { hex: '#C26A2A', name: 'Orange' }, { hex: '#B6871F', name: 'Gold' }, { hex: '#7A8F2A', name: 'Olive' },
  { hex: '#3D7A52', name: 'Green' }, { hex: '#2F7F86', name: 'Teal' }, { hex: '#3E6A9A', name: 'Blue' }, { hex: '#6B4E9A', name: 'Purple' },
  { hex: '#B8467A', name: 'Rose' }, { hex: '#5C5348', name: 'Stone' },
];

const nul = (s: string): string | null => (s.trim() ? s.trim() : null);

// ─────────── Small inputs ───────────

/** A text field that saves on Enter or when you leave it, and only if it changed. */
function InlineText({ value, onCommit, label, placeholder, bold, boxed }: {
  value: string; onCommit: (next: string) => void; label: string; placeholder?: string; bold?: boolean;
  /** A full-width field with its own box, for a form in a pop-up. */
  boxed?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;
  const cancelled = useRef(false);
  const commit = () => {
    const next = (draft ?? value).trim();
    setDraft(null);
    if (cancelled.current) { cancelled.current = false; return; }
    if (next !== value) onCommit(next);
  };
  return (
    <input
      aria-label={label}
      value={shown}
      placeholder={placeholder}
      onFocus={() => setDraft(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape' && draft !== null) { e.stopPropagation(); cancelled.current = true; setDraft(null); (e.target as HTMLInputElement).blur(); } }}
      className="focus:outline-none focus:ring-2 focus:ring-[#1B3828]/40"
      style={boxed ? { ...fieldStyle, fontWeight: bold ? 800 : 600, width: '100%' } : {
        border: 0, background: 'transparent', borderRadius: 8, padding: '3px 6px', margin: '0 -6px', fontFamily: CK.font, color: CK.ink,
        fontWeight: bold ? 800 : 600, fontSize: bold ? 17 : 13.5, width: `${Math.max(shown.length, placeholder?.length ?? 4) + 2}ch`, maxWidth: '100%',
        boxShadow: draft === null ? 'none' : `inset 0 0 0 1px ${CK.hair}`,
      }}
    />
  );
}

/** Ten colours that read on the war map and sit well with the crisis red and ivory. The current one is ringed. */
function SwatchPicker({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  return (
    <span role="group" aria-label="Cabinet colour" className="inline-flex flex-wrap items-center" style={{ gap: 6 }}>
      {SWATCHES.map(({ hex, name }) => {
        const on = hex.toLowerCase() === value.toLowerCase();
        return (
          <HoverHint key={hex} text={name}><button
            type="button"
            aria-label={`${name} colour`}
            aria-pressed={on}
            onClick={() => { if (!on) onPick(hex); }}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] flex-shrink-0 transition-transform active:scale-[0.92]"
            style={{
              width: 22, height: 22, borderRadius: '50%', border: 0, padding: 0, cursor: on ? 'default' : 'pointer', background: hex,
              boxShadow: on ? `0 0 0 2px #fff, 0 0 0 4px ${CK.forest}` : 'inset 0 1px 0 rgba(255,255,255,0.3), 0 1px 2px rgba(27,56,40,0.25)',
            }}
          /></HoverHint>
        );
      })}
    </span>
  );
}

// ─────────── Page ───────────

interface HoverState { char: Character; rect: DOMRect; color: string }

export default function CharactersPage() {
  const v = useCrisis();
  const { core, ref } = v;
  const canEdit = mayEditCharacters(v.role, v.settings);
  // A delegate sees less: their own cabinet in full, the others as far as the Crisis Director allows, nothing to change.
  const limited = v.role === 'delegate';
  const [openId, setOpenId] = useState<string | null>(null);
  const [addingCabinet, setAddingCabinet] = useState(false);
  const [cemetery, setCemetery] = useState(false);
  // The id of the cabinet a new character is being added to ('' = no cabinet); null = the pop-up is closed.
  const [adding, setAdding] = useState<string | null>(null);
  // The character under the pointer: its numbers slide in beside it (staff only). Nothing is read until the first hover.
  const [hover, setHover] = useState<HoverState | null>(null);
  const [statsOn, setStatsOn] = useState(false);
  const stats = useCharacterStats(ref, core.cabinets, v.staff && statsOn);
  const onHover = useCallback((h: HoverState | null) => {
    if (!v.staff) return;
    if (h) setStatsOn(true);
    setHover(h);
  }, [v.staff]);
  useEffect(() => {
    if (!hover) return;
    const off = () => setHover(null);
    window.addEventListener('scroll', off, true);
    return () => window.removeEventListener('scroll', off, true);
  }, [hover]);
  // ?new=<cabinet id> (or ?new=) opens the add pop-up on arrival: "Add a new character" in the Give a character drop-down sends staff here.
  useEffect(() => {
    if (!canEdit) return;
    const q = new URLSearchParams(window.location.search);
    if (!q.has('new')) return;
    const cab = q.get('new') ?? '';
    const t = window.setTimeout(() => setAdding(core.cabinets.some((c) => c.id === cab) ? cab : ''), 0);
    q.delete('new');
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${q.toString() ? `?${q}` : ''}`);
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // What a delegate may know of another cabinet: its people by name and picture, or (Settings) their profiles; whether they are gone stays hidden.
  const others = v.settings.otherCabinets;
  const foreign = useCallback((c: Character) => limited && c.cabinet_id !== v.cabinetId, [limited, v.cabinetId]);
  const shownCabinets = useMemo(() => {
    if (!limited) return core.cabinets;
    const own = core.cabinets.filter((c) => c.id === v.cabinetId);
    return others === 'hidden' ? own : [...own, ...core.cabinets.filter((c) => c.id !== v.cabinetId)];
  }, [limited, core.cabinets, v.cabinetId, others]);

  // Gone characters (dead, missing, arrested) live in the cemetery, one place for the whole crisis, never in the live grid.
  const gone = useMemo(() => core.characters.filter((c) => isGoneStatus(c.status) && !foreign(c) && (!limited || shownCabinets.some((x) => x.id === c.cabinet_id))), [core.characters, foreign, limited, shownCabinets]);
  // One a delegate still plays has to be replaced, so the crisis team also finds it at the top of its cabinet.
  const byCabinet = useMemo(() => {
    const m = new Map<string | null, Character[]>();
    const played = new Set(core.members.filter((x) => x.role === 'delegate' && x.character_id).map((x) => x.character_id));
    const toFix = (c: Character) => v.staff && isGoneStatus(c.status) && played.has(c.id);
    for (const c of [...core.characters.filter(toFix), ...core.characters.filter((x) => !toFix(x))]) {
      if (isGoneStatus(c.status) && !foreign(c) && !toFix(c)) continue;
      if (!v.staff && c.status === 'spare') continue; // nobody plays a spare; only staff see them
      const k = c.cabinet_id && core.cabinets.some((x) => x.id === c.cabinet_id) ? c.cabinet_id : null;
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return m;
  }, [core.characters, core.cabinets, core.members, v.staff, foreign]);

  const unassigned = limited ? [] : byCabinet.get(null) ?? [];
  const sections = shownCabinets.filter((cab) => !limited || cab.id === v.cabinetId || (byCabinet.get(cab.id)?.length ?? 0) > 0);
  const counts = [...sections.map((cab) => byCabinet.get(cab.id)?.length ?? 0), ...(unassigned.length > 0 ? [unassigned.length] : [])];
  const inBar = useActionsInBar();
  const heightLeft = inBar ? 90 : 150;
  const box = useRef<HTMLDivElement>(null);
  const { size, wide } = useFigureSize(box, counts.join(','), heightLeft);

  return (
    <div style={{ fontFamily: CK.font, paddingTop: 8 }}>
      <style>{FLY_CSS}</style>
      {(gone.length > 0 || v.director) && (
        <PageActions>
            {gone.length > 0 && <Btn tone="ghost" icon={<Skull size={15} strokeWidth={1.5} />} onClick={() => setCemetery(true)}>Cemetery</Btn>}
            {v.director && <Btn tone="ghost" icon={<Landmark size={15} strokeWidth={1.5} />} onClick={() => setAddingCabinet(true)}>Add a cabinet</Btn>}
        </PageActions>
      )}

      <div ref={box} className="grid" style={{ gap: 14, alignItems: wide ? 'stretch' : 'start', gridTemplateColumns: wide && counts.length > 0 ? cabinetShares(counts).map((n) => `minmax(0, ${n}fr)`).join(' ') : 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))' }}>
        {sections.map((cab) => (
          <CabinetSection
            key={cab.id}
            cab={cab}
            characters={byCabinet.get(cab.id) ?? []}
            members={core.members}
            canEditCabinet={v.director}
            canAdd={canEdit}
            limited={limited}
            own={limited && cab.id === v.cabinetId}
            names={limited && others === 'names' && cab.id !== v.cabinetId}
            onOpen={setOpenId}
            onAdd={() => setAdding(cab.id)}
            onHover={onHover}
            size={size}
            fillHeight={wide ? heightLeft : null}
          />
        ))}
        {unassigned.length > 0 && (
          <CabinetSection cab={null} characters={unassigned} members={core.members} canEditCabinet={false} canAdd={canEdit} limited={false} own={false} names={false} onOpen={setOpenId} onAdd={() => setAdding('')} onHover={onHover} size={size} fillHeight={wide ? heightLeft : null} />
        )}
        {shownCabinets.length === 0 && (
          <Card>
            <p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>{limited ? 'You are not in a cabinet yet. Ask your Crisis Director.' : 'No cabinets yet.'}</p>
            {v.director && <div style={{ marginTop: 10 }}><Btn icon={<Plus size={15} strokeWidth={1.5} />} onClick={() => setAddingCabinet(true)}>Add a cabinet</Btn></div>}
          </Card>
        )}
      </div>

      {hover && v.staff && <StatsFlyout hover={hover} stats={stats} />}
      {openId && <CharacterModal key={openId} characterId={openId} onClose={() => setOpenId(null)} />}
      {addingCabinet && v.director && <AddCabinetDialog onClose={() => setAddingCabinet(false)} />}
      {adding !== null && <NewCharacterDialog cabinetId={adding || null} onClose={() => setAdding(null)} />}
      {cemetery && <CemeteryDialog gone={gone} onClose={() => setCemetery(false)} />}
    </div>
  );
}

// ─────────── Numbers that slide in beside a character ───────────

const FLY_CSS = `
.ch-cab { container-type: inline-size; }
@container (max-width: 490px) { .ch-add-word { display: none; } }
@keyframes ch-fly-in { from { opacity: 0; transform: translateX(var(--ch-fly-from, -10px)); } to { opacity: 1; transform: none; } }
.ch-fly { animation: ch-fly-in 180ms cubic-bezier(0.22, 1, 0.36, 1); }
@media (prefers-reduced-motion: reduce) { .ch-fly { animation: none; } }
`;
const FLY_W = 188;

function StatsFlyout({ hover, stats }: { hover: HoverState; stats: CharacterStats }) {
  const { char, rect, color } = hover;
  // Beside the picture: on its right, or on its left when there is no room.
  const right = rect.right + 10 + FLY_W <= window.innerWidth - 8;
  const left = right ? rect.right + 10 : Math.max(8, rect.left - 10 - FLY_W);
  const top = Math.max(8, Math.min(rect.top + 6, window.innerHeight - 170));
  const st = stats.of(char);
  const row = (value: ReactNode, word: string) => (
    <p className="flex items-baseline" style={{ margin: 0, gap: 6 }}>
      <b style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{value}</b>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: CK.inkSoft }}>{word}</span>
    </p>
  );
  const wait = <span style={{ display: 'inline-block', width: 34, height: 18, borderRadius: 6, background: CK.well, verticalAlign: 'middle' }} />;
  return (
    <Portal>
      <div
        role="status"
        aria-label={`${char.name}: numbers`}
        className="ch-fly"
        style={{
          position: 'fixed', left, top, width: FLY_W, zIndex: 250, pointerEvents: 'none', fontFamily: CK.font,
          ['--ch-fly-from' as string]: right ? '-10px' : '10px',
          background: CK.card, borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8,
          boxShadow: `0 14px 34px rgba(58,14,15,0.22), 0 0 0 1px ${CK.hair}, inset 3px 0 0 ${color}`,
        }}
      >
        {row(stats.ready ? st.sent : wait, st.sent === 1 ? 'directive sent' : 'directives sent')}
        {row(stats.ready ? (st.avgWords ?? '0') : wait, 'words on average')}
        {row(!stats.ready ? wait : st.speakingSeconds === null ? '0s' : formatSpeakingTime(st.speakingSeconds), stats.ready && st.speakingSeconds === null ? (stats.roomsRead ? 'no seat in the room' : 'room not readable') : 'speaking in the room')}
      </div>
    </Portal>
  );
}

// ─────────── A cabinet and its characters ───────────

/** The cabinet's logo or seal. The Crisis Director clicks it to upload a new one. */
function CabinetLogo({ cab, editable }: { cab: Cabinet; editable: boolean }) {
  const { ref, reloadCore } = useCrisis();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const change = async (file: File | undefined) => {
    if (!file || busy) return;
    if (!file.type.startsWith('image/')) { notifyErr('Use a JPG, PNG, WebP or GIF image.', 'crisis-characters'); return; }
    setBusy(true);
    try {
      const url = await uploadCrisisPicture(ref, file, 'logo');
      const client = await getCrisisClient(ref.conf, ref.crisis);
      const res = await client.from('crisis_cabinets').update({ logo_url: url }).eq('id', cab.id).select('id');
      if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not save the logo.'));
      notifyOk('Logo changed', 'crisis-characters');
      await reloadCore();
    } catch (e) { notifyErr(crisisError(e, 'Could not change the logo.'), 'crisis-characters'); }
    finally { setBusy(false); }
  };

  const face = <Avatar name={cab.short_name || cab.name} src={cab.logo_url} size={44} color={cab.color} />;
  if (!editable) return face;
  return (
    <span style={{ position: 'relative', display: 'inline-block', flex: 'none', lineHeight: 0 }}>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" aria-label="Choose a new logo"
        onChange={(e) => { void change(e.target.files?.[0]); e.target.value = ''; }} />
      <HoverHint text="Change the logo"><button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label="Change the cabinet logo"
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
        style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer', borderRadius: '50%', opacity: busy ? 0.6 : 1 }}
      >
        {face}
        <span aria-hidden style={{ position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: '50%', display: 'grid', placeItems: 'center', background: CK.card, color: CK.red, boxShadow: CK.shadowSm }}>
          <Camera size={11} strokeWidth={1.6} />
        </span>
      </button></HoverHint>
    </span>
  );
}

function CabinetSection({ cab, characters, members, canEditCabinet, canAdd, limited, own, names, onOpen, onAdd, onHover, size, fillHeight }: {
  cab: Cabinet | null; characters: Character[]; members: Member[]; canEditCabinet: boolean; canAdd: boolean;
  /** A delegate's view: no backroomer, no numbers. */
  limited: boolean; own: boolean;
  /** Another cabinet the director shows by name and picture only. */
  names: boolean;
  onOpen: (id: string) => void; onAdd: () => void;
  onHover: (h: HoverState | null) => void;
  /** Every portrait on the page has this size. */
  size: number;
  /** Cabinets side by side fill the window minus this many pixels; null: as tall as their people. */
  fillHeight: number | null;
}) {
  const { ref, reloadCore, staff, characterId } = useCrisis();
  const inBar = useActionsInBar();
  const color = cab?.color ?? CK.muted;
  const [editing, setEditing] = useState(false);

  const save = async (patch: Partial<Pick<Cabinet, 'name' | 'short_name' | 'color'>>) => {
    if (!cab) return;
    try {
      await saveCabinet(ref, cab.id, patch);
      notifyOk('Saved', 'crisis-characters');
      await reloadCore();
    } catch (e) { notifyErr(crisisError(e, 'Could not save the cabinet.'), 'crisis-characters'); }
  };

  // Side by side, each cabinet fills the window and scrolls inside itself; stacked on a phone the page is the only scroll.
  // The crest stands over the bar's top edge, so it sits outside the card that clips.
  return (
    <div className="ch-cab" style={{ position: 'relative', minWidth: 0, paddingTop: 10 }}>
    {cab && <span style={{ position: 'absolute', left: 16, top: 0, zIndex: 2, lineHeight: 0 }}><Avatar name={cab.short_name || cab.name} src={cab.logo_url} size={72} color={cab.color} style={{ boxShadow: '0 0 0 3px #fff, 0 5px 14px rgba(27,56,40,0.2)' }} /></span>}
    <Card className={fillHeight === null ? (inBar ? 'md:max-h-[calc(100dvh-100px)]' : 'md:max-h-[calc(100dvh-160px)]') : undefined} style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', height: fillHeight === null ? undefined : `calc(100dvh - ${fillHeight + 10}px)` }}>
      <div
        className="flex items-center flex-wrap"
        style={{ gap: '4px 9px', minHeight: 62, boxSizing: 'border-box', padding: cab ? '8px 14px 8px 102px' : '8px 14px 8px 18px', background: cabinetTint(color, 0.14), borderBottom: `3px solid ${color}`, flex: 'none' }}
      >
        <h2 style={{ margin: 0, fontSize: 19, lineHeight: 1.15, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere', minWidth: 0 }}>{cab ? cab.name : 'No Cabinet'}</h2>
        {characters.length > 0 && <HoverHint text={characters.length === 1 ? '1 character' : `${characters.length} characters`}><b aria-label={characters.length === 1 ? '1 character' : `${characters.length} characters`} style={{ fontSize: 24, lineHeight: 1, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color }}>{characters.length}</b></HoverHint>}
        {cab && (
          <>
            {canEditCabinet && (
              <HoverHint text="Cabinet settings">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  aria-label="Cabinet settings"
                  aria-haspopup="dialog"
                  className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.95] transition-transform"
                  style={{ border: 0, cursor: 'pointer', width: 34, height: 34, borderRadius: 10, display: 'grid', placeItems: 'center', background: 'transparent', color: CK.forest }}
                >
                  <Settings size={18} strokeWidth={1.5} />
                </button>
              </HoverHint>
            )}
          </>
        )}
        <span className="flex-1" />
        {own && <span style={{ fontSize: 12.5, fontWeight: 800, color: CK.red, flexShrink: 0 }}>Your cabinet</span>}
        {canAdd && <Btn tone="ghost" size="sm" icon={<Plus size={14} strokeWidth={1.5} />} onClick={onAdd} aria-label="Add character">Add<span className="ch-add-word" style={{ marginLeft: -2 }}>character</span></Btn>}
      </div>
      {cab && canEditCabinet && editing && (
        <CabinetSettingsDialog cab={cab} onSave={save} onClose={() => setEditing(false)} />
      )}
      <div style={{ overflowY: 'auto', minHeight: 0, flex: 1 }}>
        {characters.length === 0 ? (
          <div style={{ padding: 14 }}><EmptyCast color={color} canAdd={canAdd} onAdd={onAdd} /></div>
        ) : (
          <div className="flex flex-wrap justify-center" style={{ gap: '16px 0', minHeight: '100%', boxSizing: 'border-box', padding: '20px 10px 12px', alignContent: fillHeight === null ? 'flex-start' : 'space-evenly' }}>
            {characters.map((c) => <CharacterFigure key={c.id} c={c} color={color} size={size} members={members} staff={staff} showPlayer={staff || own} showTitle={!names} isYou={limited && c.id === characterId} onOpen={() => onOpen(c.id)} onHover={onHover} />)}
          </div>
        )}
      </div>
    </Card>
    </div>
  );
}

const REMOVE_REFUSED: Record<Extract<RemoveCabinetResult, { ok: false }>['reason'], string> = {
  last: 'A crisis needs one cabinet. Add another one first, or archive the crisis in Manage.',
  draft: 'Send or undo the unsent map changes first.',
  demo: 'The shared demo keeps its people, characters and committees. You can change them in your own crisis.',
};

/** The cabinet's crest, name, short name and colour in a pop-up (the crisis pop-up shell: scroll lock, Escape, focus). Each field saves as it is left.
 *  At the bottom the Crisis Director can take the cabinet out of the crisis (asked in place; never in the demo, never the only cabinet). */
function CabinetSettingsDialog({ cab, onSave, onClose }: {
  cab: Cabinet; onSave: (patch: Partial<Pick<Cabinet, 'name' | 'short_name' | 'color'>>) => Promise<void>; onClose: () => void;
}) {
  const label = { margin: '0 0 5px', fontSize: 12.5, fontWeight: 700, color: CK.inkSoft } as const;
  const { ref, core, director, reloadCore } = useCrisis();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const removable = director && !core.crisis.is_demo && core.cabinets.length > 1;
  const count = core.characters.filter((c) => c.cabinet_id === cab.id).length;
  const goWith = count === 0 ? 'No characters go with it.' : count === 1 ? '1 character goes with it.' : `${count} characters go with it.`;

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await removeCabinet(ref, cab.id);
      if (!r.ok) {
        notifyErr(REMOVE_REFUSED[r.reason], 'crisis-characters');
        setAsking(false);
        setBusy(false);
        return;
      }
    } catch (e) {
      notifyErr(crisisError(e, 'Could not remove the cabinet.'), 'crisis-characters');
      setBusy(false);
      return;
    }
    onClose();
    notifyOk('Cabinet removed', 'crisis-characters');
    await reloadCore();
  };

  return (
    // Leave the box first, so a name still being typed is saved when the pop-up is closed from outside or with Escape.
    <CrisisDialog title="Cabinet Settings" onClose={() => { (document.activeElement as HTMLElement | null)?.blur?.(); onClose(); }} width={520}>
      <div className="flex flex-col" style={{ gap: 16, fontFamily: CK.font }}>
        <div className="flex items-center" style={{ gap: 14 }}>
          <CabinetLogo cab={cab} editable />
          <div>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 800, color: CK.ink }}>Crest</p>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: CK.inkSoft }}>Click it to choose a new picture.</p>
          </div>
        </div>
        <div>
          <p style={label}>Name</p>
          <InlineText boxed bold value={cab.name} label="Cabinet name" placeholder="Cabinet name" onCommit={(name) => { if (name) void onSave({ name }); }} />
        </div>
        <div>
          <p style={label}>Short name</p>
          <InlineText boxed value={cab.short_name ?? ''} label="Short name" placeholder="Short name" onCommit={(sn) => { void onSave({ short_name: nul(sn) }); }} />
        </div>
        <div>
          <p style={label}>Colour</p>
          <SwatchPicker value={cab.color} onPick={(hex) => { void onSave({ color: hex }); }} />
        </div>
        {removable && asking && (
          <ConfirmInline
            text={`Remove this cabinet? ${goWith} Its resources, its characters' resources and their private backroom messages are deleted for good. Delegates keep their directives and wait for a new character. The committee and its seats in Manage stay.`}
            confirmLabel={busy ? 'Removing' : 'Yes, remove it'}
            busy={busy}
            onConfirm={() => { void remove(); }}
            onCancel={() => setAsking(false)}
          />
        )}
        <div className="flex items-center justify-between flex-wrap" style={{ gap: 10 }}>
          {removable && !asking ? (
            <button
              type="button"
              onClick={() => setAsking(true)}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
              style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer', fontFamily: CK.font, fontSize: 13.5, fontWeight: 700, color: CK.danger, textDecoration: 'underline' }}
            >
              Remove this cabinet
            </button>
          ) : <span />}
          <Btn icon={<Check size={15} strokeWidth={1.6} />} onClick={onClose}>Done</Btn>
        </div>
      </div>
    </CrisisDialog>
  );
}

/** A character is its picture, big, with the name and role beneath and no card around it. Staff see the backroomer who answers as a small picture
 *  over the top right corner of the portrait, and under the role the name of the person who plays the character. */
function CharacterFigure({ c, color, size, members, staff, showPlayer, showTitle, isYou, onOpen, onHover }: {
  c: Character; color: string; size: number; members: Member[]; staff: boolean; showPlayer: boolean; showTitle: boolean; isYou: boolean; onOpen: () => void; onHover: (h: HoverState | null) => void;
}) {
  const { director } = useCrisis();
  const pic = useRef<HTMLButtonElement>(null);
  const owner = members.find((m) => m.id === c.owner_member_id) ?? null;
  const delegates = members.filter((m) => m.character_id === c.id && m.role === 'delegate');
  const spare = c.status === 'spare';
  // Dead, arrested or missing while a delegate still plays it: the picture itself is the way to give them a new character.
  const fix = staff && isGoneStatus(c.status) && delegates.length > 0;
  const big = size > 130;
  const enter = () => { const r = pic.current?.getBoundingClientRect(); if (r) onHover({ char: c, rect: r, color }); };
  const leave = () => onHover(null);
  return (
    <div className="flex flex-col items-center" style={{ gap: 5, textAlign: 'center', width: cellW(size), padding: '0 3px', boxSizing: 'border-box' }}>
      <div onMouseEnter={fix ? undefined : enter} onMouseLeave={fix ? undefined : leave} className="flex flex-col items-center" style={{ gap: big ? 9 : 6, minWidth: 0, maxWidth: '100%' }}>
        <div style={{ position: 'relative', lineHeight: 0 }}>
          {fix ? <GoneFix char={c} players={delegates} size={size} color={color} /> : <button
            ref={pic}
            type="button"
            onClick={onOpen}
            onFocus={enter}
            onBlur={leave}
            aria-label={`Open ${c.name}`}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform hover:-translate-y-px"
            style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer', borderRadius: '50%', lineHeight: 0, opacity: spare ? 0.7 : 1, boxShadow: spare ? `0 0 0 2px ${CK.card}, 0 0 0 3px ${CK.muted}` : undefined }}
          >
            <Avatar name={c.name} src={c.picture_url} size={size} color={color} />
          </button>}
          {staff && (
            <span style={{ position: 'absolute', top: -4, right: -6, lineHeight: 0, zIndex: 1 }}>
              <CharacterOwnerPicker char={c} owner={owner} size={big ? 42 : 32} editable={director} />
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onOpen}
          tabIndex={fix ? undefined : -1}
          aria-hidden={fix ? undefined : true}
          style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer', fontFamily: CK.font, color: CK.ink, minWidth: 0, maxWidth: '100%' }}
        >
          <b style={{ display: 'block', fontSize: big ? 16.5 : 14.5, fontWeight: 800, lineHeight: 1.22, overflowWrap: 'anywhere' }}>{c.name}</b>
          {fix && <span style={{ display: 'block', fontSize: 13, lineHeight: 1.3, fontWeight: 800, color: statusColor(c.status) }}>{STATUS_WORD[c.status]}, needs a new character</span>}
          {isYou && <span style={{ display: 'block', fontSize: 12, fontWeight: 800, color: CK.red }}>You</span>}
          {showTitle && !fix && c.title && <span style={{ display: 'block', fontSize: big ? 13.5 : 12.5, lineHeight: 1.3, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{c.title}</span>}
          {spare && <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: statusColor(c.status) }}>{STATUS_WORD[c.status]}</span>}
        </button>
      </div>
      {showPlayer && !spare && <PlayerLine delegates={delegates} c={c} staff={staff} />}
    </div>
  );
}

/** Who plays the character: their name (it opens their MUN CV when they have an account). Staff also see an empty seat. */
function PlayerLine({ delegates, c, staff }: { delegates: Member[]; c: Character; staff: boolean }) {
  if (delegates.length === 0) {
    if (!staff) return null;
    return (
      <HoverHint text="Nobody plays this character yet">
        <span className="inline-flex items-center" style={{ gap: 4, fontSize: 12, fontWeight: 600, color: CK.muted }}>
          <UserRound size={12} strokeWidth={1.5} aria-hidden />Nobody yet
        </span>
      </HoverHint>
    );
  }
  return (
    <span className="flex flex-col items-center" style={{ gap: 1, minWidth: 0, maxWidth: '100%' }}>
      {delegates.map((d) => {
        const who = delegateLabel(d, c);
        return (
          <ProfileLink key={d.id} userId={d.user_id} name={who ?? undefined} newTab>
            <span style={{ display: 'block', fontSize: 12.5, lineHeight: 1.3, fontWeight: 700, color: CK.forest, overflowWrap: 'anywhere', textAlign: 'center' }}>
              <UserRound size={12} strokeWidth={1.5} aria-hidden style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />{who ?? 'Name not set'}
            </span>
          </ProfileLink>
        );
      })}
    </span>
  );
}

// ─────────── The cemetery ───────────

/** Every gone character of the crisis (dead, missing, arrested) in one place: the picture greyed with a white icon over it, never red. A press opens the
 *  same character pop-up in place of this one (a pop-up never opens another on top of itself), with everything from before they were gone. */
function CemeteryDialog({ gone, onClose }: { gone: Character[]; onClose: () => void }) {
  const { core } = useCrisis();
  const [openId, setOpenId] = useState<string | null>(null);
  if (openId) return <CharacterModal key={openId} characterId={openId} onClose={() => setOpenId(null)} />;
  const cabIndex = new Map(core.cabinets.map((c, i) => [c.id, i]));
  const sorted = [...gone].sort((a, b) => (cabIndex.get(a.cabinet_id ?? '') ?? 99) - (cabIndex.get(b.cabinet_id ?? '') ?? 99) || a.name.localeCompare(b.name));
  return (
    <CrisisDialog title="Cemetery" onClose={onClose} width={820}>
      <div style={{ display: 'grid', gap: '18px 10px', gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))' }}>
        {sorted.map((c) => {
          const cab = core.cabinets.find((x) => x.id === c.cabinet_id);
          return (
            <div key={c.id} className="flex flex-col items-center" style={{ gap: 6, textAlign: 'center', minWidth: 0 }}>
              <button
                type="button"
                onClick={() => setOpenId(c.id)}
                aria-label={`Open ${c.name}`}
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform hover:-translate-y-px"
                style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer', borderRadius: '50%', lineHeight: 0 }}
              >
                <span style={{ position: 'relative', display: 'inline-block', lineHeight: 0 }}>
                  <span style={{ display: 'inline-block', filter: 'grayscale(1)', opacity: 0.55 }}><Avatar name={c.name} src={c.picture_url} size={108} color={cab?.color ?? CK.muted} /></span>
                  <span aria-hidden style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#FFFFFF' }}>
                    <span style={{ width: 52, height: 52, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'rgba(28,20,16,0.62)' }}><StatusIcon status={c.status} size={28} /></span>
                  </span>
                </span>
              </button>
              <b style={{ fontSize: 14.5, fontWeight: 800, lineHeight: 1.25, color: CK.ink, overflowWrap: 'anywhere' }}>{c.name}</b>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: CK.inkSoft }}>{STATUS_WORD[c.status]}</span>
              {c.title && <span style={{ fontSize: 12.5, lineHeight: 1.3, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{c.title}</span>}
            </div>
          );
        })}
      </div>
    </CrisisDialog>
  );
}

/** A small illustrated empty state: a ring of empty portraits around a plus. */
function EmptyCast({ color, canAdd, onAdd }: { color: string; canAdd: boolean; onAdd: () => void }) {
  const ghost = (size: number, o: number) => (
    <span aria-hidden style={{ width: size, height: size, borderRadius: '50%', border: `2px dashed ${color}`, background: cabinetTint(color, 0.08), opacity: o, display: 'grid', placeItems: 'center', color, flex: 'none' }}>
      <UserRound size={Math.round(size * 0.5)} strokeWidth={1.4} />
    </span>
  );
  return (
    <div className="flex flex-col items-center" style={{ gap: 10, padding: '14px 8px 6px', textAlign: 'center' }}>
      <div className="flex items-center" style={{ gap: 0 }}>
        <span style={{ marginRight: -14 }}>{ghost(44, 0.55)}</span>
        <span style={{ zIndex: 1 }}>{ghost(64, 1)}</span>
        <span style={{ marginLeft: -14 }}>{ghost(44, 0.55)}</span>
      </div>
      <b style={{ fontSize: 15, color: CK.ink }}>Nobody sits here yet</b>
      {canAdd && <Btn icon={<Plus size={15} strokeWidth={1.5} />} onClick={onAdd}>Add the first character</Btn>}
    </div>
  );
}
