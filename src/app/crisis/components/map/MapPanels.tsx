'use client';
// Gavelling Crisis map: the small panels that sit on the map card (top right on a wide screen,
// under the map on a phone): unit picker, editor and viewer, the territory card (a country or a drawn
// area: who holds it, and how to reshape it), drawing new territory, and a character's card.
// Each panel keeps its own form state; the caller gives it a `key` so a new subject starts clean.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, ChevronDown, Eye, ImagePlus, Pencil, Plus, RotateCcw, Trash2, X, Undo2 } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { crisisError } from '@/lib/crisis/api';
import { amount as fmtAmount } from '@/lib/crisis/format';
import { Btn, CK, FieldLabel, fieldStyle } from '../../crisisKit';
import type { Character, MapShape, MapUnit, UnitKind } from '@/lib/crisis/types';
import { ZONE_COLORS, ZONE_NAME_MAX, ZONE_NO_TYPE_COLOR, type ZoneType } from '@/lib/crisis/zones';
import { CUSTOM_UNIT_DETAILS_MAX, safePictureUrl, unitDetailsOf, unitPictureOf, type CustomUnitType } from '@/lib/crisis/unitTypes';
import { UNIT_PRESET_ERAS, presetsByEra, type UnitPreset } from '@/lib/crisis/unitPresets';
import { KIND_META, KIND_ORDER } from './mapData';
import { glyphSvg } from './glyphs';
import { OwnerMenu, PartyInline, useParty, type PartyMode } from './partyKit';
import { HoverHint } from '@/components/HoverHint';

/** A cabinet, or (party) a third party that owns things on the map; both are listed as owners. */
export interface PanelCabinet { id: string; name: string; short: string; color: string; party?: boolean }

export interface UnitDraft {
  name: string;
  kind: UnitKind;
  /** The amount shown on the token (database column `strength`). */
  strength: number;
  owner: string | null;
  note: string;
  revealed: string[];
  /** How far it sees, in km; null = the default for its kind. */
  sight: number | null;
  /** A custom troop type (a key into the crisis settings), its own picture and its details. */
  customType: string | null;
  picture: string | null;
  details: string;
}

function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="wm-panel" style={{ fontFamily: CK.font }}>
      <div className="flex items-start justify-between" style={{ gap: 10, marginBottom: 10 }}>
        <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{title}</h3>
        <button
          type="button" onClick={onClose} aria-label="Close"
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
          style={{ border: 0, background: 'transparent', cursor: 'pointer', color: CK.inkSoft, lineHeight: 0, padding: 2, borderRadius: 8 }}
        >
          <X size={17} strokeWidth={1.5} />
        </button>
      </div>
      {children}
    </div>
  );
}

// ─────────── Saving by itself ───────────
// A card of an existing unit, area or zone has no Save button: every change is kept as soon as it is made. A toggle, a chip or a
// choice is kept at once; typing is kept after a short pause or when the field is left; closing the card keeps what is waiting.
// The card keeps its own copy of the form; when the map's copy changes from outside (another person, a drag on the map, a
// change that could not be kept and was put back) the form follows it.

type SaveStatus = 'idle' | 'saving' | 'saved';
const AUTOSAVE_PAUSE_MS = 600;
const AUTOSAVE_QUICK_MS = 60;

// Changes waiting to be kept: the map's Undo and Redo take these back first (restoring the earlier value and cancelling the
// pending save) before touching anything that was already kept.
interface PanelEdit { canUndo: () => boolean; canRedo: () => boolean; undo: () => void; redo: () => void }
const panelEdits = new Set<PanelEdit>();
const panelListeners = new Set<() => void>();
const notifyPanelEdits = () => { panelListeners.forEach((l) => l()); };
/** For useSyncExternalStore: "<undo><redo>" as two 0/1 digits. */
export function panelEditState(): string {
  let u = '0'; let r = '0';
  panelEdits.forEach((e) => { if (e.canUndo()) u = '1'; if (e.canRedo()) r = '1'; });
  return u + r;
}
export function subscribePanelEdits(l: () => void): () => void { panelListeners.add(l); return () => { panelListeners.delete(l); }; }
export function undoPanelEdit(): boolean {
  const list = Array.from(panelEdits).reverse().filter((e) => e.canUndo());
  if (!list.length) return false;
  list[0].undo(); return true;
}
export function redoPanelEdit(): boolean {
  const list = Array.from(panelEdits).reverse().filter((e) => e.canRedo());
  if (!list.length) return false;
  list[0].redo(); return true;
}

const keyWith = <T,>(norm: ((v: T) => T) | undefined, v: T): string => JSON.stringify(norm ? norm(v) : v);

function useAutoSave<T>(initial: T, o: {
  enabled: boolean; save: (v: T) => void | boolean | Promise<void | boolean>; ready?: (v: T) => boolean;
  /** The form as it is kept (text trimmed, lists in one order): two forms with the same kept look are the same, so a trailing space being typed is never taken away. */
  norm?: (v: T) => T;
}) {
  const [d, setDState] = useState<T>(initial);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const cur = useRef<T>(initial);
  const saved = useRef(keyWith(o.norm, initial));
  const opts = useRef(o);
  useEffect(() => { opts.current = o; });
  const timer = useRef<number | null>(null);
  const busy = useRef(false);
  const again = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => undefined);
  /** The values before each change still waiting to be kept (Undo), and the ones Undo took back (Redo). */
  const hist = useRef<T[]>([]);
  const fwd = useRef<T[]>([]);
  const forget = () => { if (hist.current.length || fwd.current.length) { hist.current = []; fwd.current = []; notifyPanelEdits(); } };

  useEffect(() => {
    flushRef.current = async () => {
      if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; }
      if (!opts.current.enabled) return;
      if (busy.current) { again.current = true; return; }
      const v = cur.current; const k = keyWith(opts.current.norm, v);
      if (k === saved.current) { forget(); return; }
      if (opts.current.ready && !opts.current.ready(v)) return;
      forget();
      const was = saved.current;
      busy.current = true; saved.current = k; setStatus('saving');
      let landed = true;
      try { landed = (await opts.current.save(v)) !== false; } catch { landed = false; /* the caller said why */ }
      busy.current = false;
      // Not saved: never say it was, and the next change (or closing the card) tries again.
      if (!landed) { saved.current = was; again.current = false; setStatus('idle'); return; }
      if (again.current) { again.current = false; void flushRef.current(); return; }
      setStatus('saved');
    };
  });

  const set = useCallback((patch: Partial<T>, quick = false) => {
    const next = { ...cur.current, ...patch } as T;
    // Typing in a burst is one step; every choice is its own.
    if (opts.current.enabled && (quick || timer.current === null)) { hist.current = [...hist.current.slice(-29), cur.current]; fwd.current = []; notifyPanelEdits(); }
    cur.current = next; setDState(next); setStatus((x) => (x === 'saved' ? 'idle' : x));
    if (!opts.current.enabled) return;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void flushRef.current(); }, quick ? AUTOSAVE_QUICK_MS : AUTOSAVE_PAUSE_MS);
  }, []);
  const flush = useCallback(() => { void flushRef.current(); }, []);
  /** Puts the form to `v` and keeps it after the usual pause only when it differs from what was last kept. */
  const jump = useCallback((v: T) => {
    cur.current = v; setDState(v); setStatus((x) => (x === 'saved' ? 'idle' : x));
    if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; }
    if (keyWith(opts.current.norm, v) !== saved.current) timer.current = window.setTimeout(() => { void flushRef.current(); }, AUTOSAVE_PAUSE_MS);
    notifyPanelEdits();
  }, []);
  useEffect(() => {
    const entry: PanelEdit = {
      canUndo: () => hist.current.length > 0,
      canRedo: () => fwd.current.length > 0,
      undo: () => { const prev = hist.current.pop(); if (prev === undefined) return; fwd.current.push(cur.current); jump(prev); },
      redo: () => { const nxt = fwd.current.pop(); if (nxt === undefined) return; hist.current.push(cur.current); jump(nxt); },
    };
    panelEdits.add(entry);
    return () => { panelEdits.delete(entry); notifyPanelEdits(); };
  }, [jump]);
  /** Drops what is waiting (the thing is being deleted). */
  const discard = useCallback(() => {
    if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; }
    saved.current = keyWith(opts.current.norm, cur.current);
  }, []);

  // The map's copy changed from outside: follow it (unless something of ours is typed and waiting, or being kept).
  const initKey = keyWith(o.norm, initial);
  useEffect(() => {
    if (initKey === saved.current || initKey === keyWith(opts.current.norm, cur.current) || busy.current || timer.current !== null) return;
    cur.current = initial; saved.current = initKey; setDState(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initKey]);

  // Closing the card (or choosing something else) keeps what is waiting.
  useEffect(() => () => { void flushRef.current(); }, []);

  return { d, set, status, flush, discard };
}

/** "Saving" / "Saved", in a row of fixed height so the card never jumps. */
function SaveState({ status }: { status: SaveStatus }) {
  return (
    <span aria-live="polite" className="inline-flex items-center" style={{ height: 18, gap: 4, fontSize: 12, fontWeight: 700, color: CK.muted }}>
      {status === 'saving' ? 'Saving' : status === 'saved' ? (<><Check size={13} strokeWidth={1.8} aria-hidden />Saved</>) : null}
    </span>
  );
}

function Dot({ color, dashed }: { color: string; dashed?: boolean }) {
  return (
    <i
      aria-hidden
      style={{
        display: 'inline-block', width: 11, height: 11, borderRadius: '50%', flex: 'none',
        background: dashed ? 'transparent' : color, border: dashed ? `1.5px dashed ${CK.inkSoft}` : 'none',
      }}
    />
  );
}

function CheckRow({ label, color, checked, onChange }: { label: string; color: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center" style={{ gap: 8, fontSize: 13, color: CK.ink, cursor: 'pointer', padding: '3px 0' }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ accentColor: CK.forest, width: 15, height: 15, flex: 'none' }} />
      <Dot color={color} />
      <span style={{ overflowWrap: 'anywhere' }}>{label}</span>
    </label>
  );
}

function toggled(list: string[], id: string, on: boolean): string[] {
  const without = list.filter((x) => x !== id);
  return on ? [...without, id] : without;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div style={{ marginBottom: 10 }}><FieldLabel>{label}</FieldLabel>{children}</div>;
}

/** A unit kind drawn as its glyph in ink. */
export function KindGlyph({ kind, size = 22 }: { kind: UnitKind; size?: number }) {
  return <span aria-hidden style={{ display: 'inline-flex', lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: glyphSvg(kind, size, CK.ink) }} />;
}

/** A round picture (a custom troop's or a unit's), or the custom glyph when there is none. */
export function PictureDisc({ src, size = 26, ring }: { src: string | null; size?: number; ring?: string }) {
  const url = safePictureUrl(src);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" draggable={false} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flex: 'none', display: 'block', boxShadow: ring ? `0 0 0 3px ${ring}` : `0 0 0 1px ${CK.hair}`, background: '#fff' }} />
  ) : <KindGlyph kind="custom" size={Math.round(size * 0.9)} />;
}
function TypeDisc({ type, size }: { type: CustomUnitType; size: number }) { return <PictureDisc src={type.picture_url ?? null} size={size} />; }

/** One row of choices that wraps: the cabinets, the third parties, and optionally "Nobody". With the map power, "Someone else…" adds a party in place. */
export function OwnerPicker({ value, cabinets, withNobody, disabled, ariaLabel, onChange }: {
  /** undefined: nobody has been chosen yet (not even "Nobody"). */
  value: string | null | undefined; cabinets: PanelCabinet[]; withNobody?: boolean; disabled?: boolean; ariaLabel: string; onChange: (id: string | null) => void;
}) {
  const api = useParty();
  const [mode, setMode] = useState<PartyMode>(null);
  const parties = cabinets.filter((c) => c.party);
  const options: Array<{ id: string | null; label: string; title: string; color: string; dashed?: boolean; party?: boolean }> = [
    ...cabinets.filter((c) => !c.party).map((c) => ({ id: c.id as string | null, label: c.short, title: c.name, color: c.color })),
    ...parties.map((c) => ({ id: c.id as string | null, label: c.short, title: c.name, color: c.color, party: true })),
    ...(withNobody ? [{ id: null as string | null, label: 'Nobody', title: 'Nobody', color: CK.inkSoft, dashed: true }] : []),
  ];
  return (
    <div>
      <div role="radiogroup" aria-label={ariaLabel} className="flex flex-wrap" style={{ background: CK.well, borderRadius: 11, padding: 3, gap: 2 }}>
        {options.map((o) => {
          const on = o.id === value;
          return (
            <span key={o.id ?? 'nobody'} className="inline-flex items-center" style={{ background: on ? CK.card : 'transparent', borderRadius: 8, boxShadow: on ? CK.shadowSm : 'none' }}>
              <HoverHint text={o.title}><button
                type="button" role="radio" aria-checked={on} disabled={disabled}
                onClick={() => onChange(o.id)}
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] inline-flex items-center"
                style={{
                  gap: 6, border: 0, padding: o.party && api ? '5px 4px 5px 10px' : '5px 10px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: disabled ? 'not-allowed' : 'pointer',
                  background: 'transparent', color: on ? CK.forest : CK.inkSoft, fontFamily: CK.font,
                }}
              >
                <Dot color={o.color} dashed={o.dashed} />
                <span style={{ overflowWrap: 'anywhere', textAlign: 'left' }}>{o.label}</span>
              </button></HoverHint>
              {o.party && api && o.id && (
                <>
                  <HoverHint text="Rename or recolour"><button type="button" aria-label={`Change ${o.title}`} disabled={disabled} onClick={() => setMode({ kind: 'edit', id: o.id as string })} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ border: 0, background: 'transparent', cursor: 'pointer', color: CK.inkSoft, lineHeight: 0, padding: '5px 3px', borderRadius: 7 }}>
                    <Pencil size={12} strokeWidth={1.5} aria-hidden />
                  </button></HoverHint>
                  <HoverHint text="Remove"><button type="button" aria-label={`Remove ${o.title}`} disabled={disabled} onClick={() => setMode({ kind: 'remove', id: o.id as string })} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ border: 0, background: 'transparent', cursor: 'pointer', color: CK.inkSoft, lineHeight: 0, padding: '5px 6px 5px 3px', borderRadius: 7 }}>
                    <Trash2 size={12} strokeWidth={1.5} aria-hidden />
                  </button></HoverHint>
                </>
              )}
            </span>
          );
        })}
        {api && (
          <button
            type="button" disabled={disabled} onClick={() => setMode({ kind: 'new' })}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] inline-flex items-center"
            style={{ gap: 5, border: 0, padding: '5px 10px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: disabled ? 'not-allowed' : 'pointer', background: 'transparent', color: CK.forest, fontFamily: CK.font }}
          >
            <Plus size={13} strokeWidth={1.5} aria-hidden />Someone else…
          </button>
        )}
      </div>
      {mode && api && (
        <div style={{ marginTop: 8, padding: 10, borderRadius: 11, background: CK.card, boxShadow: `inset 0 0 0 1px ${CK.hair}` }}>
          <PartyInline
            mode={mode} parties={parties} api={api} onCancel={() => setMode(null)}
            onDone={(r) => {
              setMode(null);
              if (r?.added) onChange(r.added);
              else if (r?.removed && r.removed === value) onChange(null);
            }}
          />
        </div>
      )}
    </div>
  );
}

/** Step 1 of adding a unit: choose what kind it is. */
export function KindPicker({ customTypes = [], onPick, onClose }: { customTypes?: CustomUnitType[]; onPick: (k: UnitKind, custom?: CustomUnitType, preset?: UnitPreset) => void; onClose: () => void }) {
  const [presets, setPresets] = useState(false);
  const [era, setEra] = useState<string>(UNIT_PRESET_ERAS[0]);
  // Step 1b: a ready unit (name, kind and starting amount) from an era. Replaces the kinds; Back returns.
  if (presets) {
    return (
      <Shell title="Start From a Preset" onClose={onClose}>
        <Btn size="sm" tone="ghost" icon={<ArrowLeft size={14} strokeWidth={1.5} aria-hidden />} onClick={() => setPresets(false)}>All kinds</Btn>
        <div style={{ margin: '10px 0 8px' }}>
          <GSelect value={era} onChange={setEra} options={UNIT_PRESET_ERAS.map((e) => ({ value: e, label: e }))} aria-label="Era" />
        </div>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 280, overflowY: 'auto' }}>
          {presetsByEra(era).map((p) => (
            <li key={p.id}>
              <button
                type="button" onClick={() => onPick(p.kind, undefined, p)}
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] flex items-center w-full text-left active:scale-[0.98] transition-transform"
                style={{ gap: 10, border: 0, borderRadius: 11, padding: '7px 8px', background: 'transparent', cursor: 'pointer', fontFamily: CK.font, color: CK.ink }}
              >
                <KindGlyph kind={p.kind} size={22} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 13, fontWeight: 700, overflowWrap: 'anywhere' }}>{p.name}</b>
                  <span style={{ display: 'block', fontSize: 11.5, color: CK.inkSoft }}>{KIND_META[p.kind].label}</span>
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, color: CK.inkSoft, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{fmtAmount(p.strength)} {p.counts}</span>
              </button>
            </li>
          ))}
        </ul>
      </Shell>
    );
  }
  return (
    <Shell title="Add a Unit" onClose={onClose}>
      <p style={{ margin: '0 0 10px', fontSize: 13, color: CK.inkSoft }}>Choose what kind of unit, then click the map to place it.</p>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
        {KIND_ORDER.map((k) => (
          <HoverHint key={k} text={KIND_META[k].label}><button type="button" onClick={() => onPick(k)}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] flex flex-col items-center justify-center active:scale-[0.97] transition-transform"
            style={{ gap: 4, border: 0, borderRadius: 12, padding: '10px 2px 7px', background: CK.well, color: CK.ink, cursor: 'pointer', fontFamily: CK.font, fontSize: 11, fontWeight: 700, minWidth: 0 }}
          >
            <KindGlyph kind={k} size={24} />
            <span style={{ overflowWrap: 'anywhere', textAlign: 'center', lineHeight: 1.15 }}>{KIND_META[k].label}</span>
          </button></HoverHint>
        ))}
      </div>
      <div style={{ marginTop: 10 }}>
        <Btn size="sm" tone="ghost" onClick={() => setPresets(true)}>Start from a preset</Btn>
      </div>
      {customTypes.length > 0 && (
        <>
          <p style={{ margin: '12px 0 6px', fontSize: 12, fontWeight: 700, color: CK.inkSoft }}>Your custom troops</p>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {customTypes.map((t) => (
              <HoverHint key={t.key} text={t.name}><button type="button" onClick={() => onPick('custom', t)}
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] flex flex-col items-center justify-center active:scale-[0.97] transition-transform"
                style={{ gap: 4, border: 0, borderRadius: 12, padding: '10px 4px 7px', background: CK.well, color: CK.ink, cursor: 'pointer', fontFamily: CK.font, fontSize: 11, fontWeight: 700, minWidth: 0 }}
              >
                <TypeDisc type={t} size={26} />
                <span style={{ overflowWrap: 'anywhere', textAlign: 'center', lineHeight: 1.15 }}>{t.name}</span>
              </button></HoverHint>
            ))}
          </div>
        </>
      )}
    </Shell>
  );
}

/** Step 2 of adding a unit: the kind is chosen, now the map is clicked. */
export function PlaceUnitPanel({ kind, custom, preset, onBack, onClose }: { kind: UnitKind; custom?: CustomUnitType | null; preset?: UnitPreset | null; onBack: () => void; onClose: () => void }) {
  return (
    <Shell title="Place the Unit" onClose={onClose}>
      <div className="flex items-center" style={{ gap: 8, marginBottom: 10 }}>
        {custom ? <PictureDisc src={custom.picture_url ?? null} size={26} /> : <KindGlyph kind={kind} size={22} />}
        <b style={{ fontSize: 14, overflowWrap: 'anywhere' }}>{custom ? custom.name : preset ? preset.name : KIND_META[kind].label}</b>
      </div>
      <p style={{ margin: '0 0 10px', fontSize: 13, color: CK.inkSoft }}>Click the map where it should go.</p>
      <Btn size="sm" tone="ghost" onClick={onBack}>Change kind</Btn>
    </Shell>
  );
}

/**
 * Who a NEW unit is shown to by default (HultMUN, 23 Nov 2026): every other cabinet, so the crisis director does not have to
 * go round each new place ticking "Known to". The director can untick any of them. A spy starts hidden (spies are never spotted).
 */
export function defaultKnownTo(cabinets: PanelCabinet[], owner: string | null, kind: UnitKind): string[] {
  if (kind === 'spy') return [];
  return cabinets.filter((c) => !c.party && c.id !== owner).map((c) => c.id);
}

/** The unit form: the draft plus the amount as typed (so the 0 can be cleared while typing). */
type UnitForm = UnitDraft & { amountText: string };
const amountOk = (t: string): boolean => /^\d{1,7}$/.test(t.trim()) && Number(t) <= 1000000;
const unitFormOf = (d: UnitDraft): UnitForm => ({ ...d, amountText: String(Number.isFinite(d.strength) ? d.strength : 0) });

/** The editor for a unit (staff) and for a unit about to be added. A unit that is already on the map is kept as it is changed. */
export function UnitEditor({
  isNew, initial, cabinets, busy, customTypes = [], onUploadPicture, onSubmit, onDelete, onClose,
}: {
  isNew: boolean; initial: UnitDraft; cabinets: PanelCabinet[]; busy: boolean;
  customTypes?: CustomUnitType[]; onUploadPicture?: (file: File) => Promise<string>;
  onSubmit: (d: UnitDraft) => void | Promise<void | boolean>; onDelete?: () => void; onClose: () => void;
}) {
  const form = useAutoSave<UnitForm>(unitFormOf(initial), {
    enabled: !isNew,
    norm: (f) => ({ ...f, name: f.name.trim(), note: f.note.trim(), details: f.details.trim(), revealed: [...f.revealed].sort(), amountText: amountOk(f.amountText) ? String(Number(f.amountText)) : f.amountText.trim() }),
    ready: (f) => f.name.trim().length > 0 && amountOk(f.amountText),
    save: (f) => { const { amountText, ...rest } = f; return onSubmit({ ...rest, strength: Number(amountText) }); },
  });
  const d = form.d;
  const [confirm, setConfirm] = useState(false);
  const [moreOpen, setMoreOpen] = useState(!!initial.picture || !!initial.details.trim());
  const [uploading, setUploading] = useState(false);
  const [picErr, setPicErr] = useState('');
  const fileInput = useRef<HTMLInputElement | null>(null);
  const type = d.customType ? customTypes.find((t) => t.key === d.customType) ?? null : null;
  const shownPicture = safePictureUrl(d.picture) ?? safePictureUrl(type?.picture_url);
  const pickPicture = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = '';
    if (!file || !onUploadPicture) return;
    setUploading(true); setPicErr('');
    try { const url = await onUploadPicture(file); form.set({ picture: url }, true); }
    catch (e) { setPicErr(crisisError(e, 'Could not upload the picture.')); }
    finally { setUploading(false); }
  };
  const [amountErr, setAmountErr] = useState(false);
  const others = cabinets.filter((c) => !c.party && c.id !== d.owner);
  const valid = d.name.trim().length > 0;
  const submit = () => {
    if (!amountOk(d.amountText)) { setAmountErr(true); return; }
    const { amountText, ...rest } = d;
    void onSubmit({ ...rest, strength: Number(amountText) });
  };
  const amount = (
    <Field label="Amount">
      <input
        type="text" inputMode="numeric" autoComplete="off" aria-invalid={amountErr} aria-label="Amount"
        style={{ ...fieldStyle, padding: '6px 10px', ...(amountErr ? { boxShadow: `0 0 0 2px ${CK.red}` } : {}) }} value={d.amountText}
        onChange={(e) => { form.set({ amountText: e.target.value.replace(/[^0-9]/g, '').slice(0, 7) }); setAmountErr(false); }}
        onBlur={() => { if (!isNew && !amountOk(d.amountText)) setAmountErr(true); else form.flush(); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && valid && !busy) { if (isNew) submit(); else form.flush(); } }}
      />
    </Field>
  );
  const amountMsg = amountErr ? <p role="alert" style={{ margin: '-4px 0 8px', fontSize: 12, fontWeight: 600, color: CK.red }}>Enter a whole number from 0 to 1,000,000.</p> : null;
  const more = (
    <div style={{ marginBottom: 10 }}>
      <button
        type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] inline-flex items-center"
        style={{ gap: 4, border: 0, background: 'transparent', cursor: 'pointer', color: CK.forest, fontSize: 13, fontWeight: 700, padding: '2px 0', fontFamily: CK.font }}
      >
        <ChevronDown size={15} strokeWidth={1.5} style={{ transform: moreOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />More
      </button>
      {moreOpen && (
        <div style={{ marginTop: 8 }}>
          <Field label="Picture">
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => { void pickPicture(e.target.files?.[0]); }} />
            <div className="flex items-center flex-wrap" style={{ gap: 10 }}>
              <PictureDisc src={shownPicture} size={44} />
              {onUploadPicture && (
                <Btn size="sm" tone="ghost" disabled={uploading} icon={<ImagePlus size={14} strokeWidth={1.5} />} onClick={() => fileInput.current?.click()}>
                  {uploading ? 'Uploading' : d.picture ? 'Change picture' : 'Add a picture'}
                </Btn>
              )}
              {d.picture && <Btn size="sm" tone="ghost" onClick={() => form.set({ picture: null }, true)}>Remove picture</Btn>}
            </div>
            {!d.picture && type?.picture_url && <p style={{ margin: '6px 0 0', fontSize: 12, color: CK.inkSoft }}>It uses the picture of {type.name}.</p>}
            {picErr && <p role="alert" style={{ margin: '6px 0 0', fontSize: 12, fontWeight: 600, color: CK.red }}>{picErr}</p>}
          </Field>
          <Field label="Details">
            <textarea
              style={{ ...fieldStyle, minHeight: 64, resize: 'vertical' }} value={d.details} maxLength={CUSTOM_UNIT_DETAILS_MAX} aria-label="Details"
              placeholder={type?.details ? type.details : 'What it is and what it can do (optional)'}
              onChange={(e) => form.set({ details: e.target.value })} onBlur={form.flush}
            />
          </Field>
        </div>
      )}
    </div>
  );
  const knownField = others.length > 0 ? (
    <Field label="Known to">
      {others.map((c) => (
        <CheckRow
          key={c.id} label={c.name} color={c.color} checked={d.revealed.includes(c.id)}
          onChange={(on) => form.set({ revealed: toggled(d.revealed, c.id, on) }, true)}
        />
      ))}
    </Field>
  ) : null;
  const ownerNow = d.owner ? cabinets.find((c) => c.id === d.owner) ?? null : null;
  const ownerField = (
    <Field label="Owner">
      <OwnerMenu
        value={d.owner ?? null} choices={cabinets} ariaLabel="Owner"
        onChange={(v) => {
          // A new unit that is shown to everyone else keeps following the owner: the old owner now counts as "someone else".
          const oldOwner = d.owner;
          const base = isNew && d.kind !== 'spy' && oldOwner && !d.revealed.includes(oldOwner) && d.revealed.length === defaultKnownTo(cabinets, oldOwner, d.kind).length
            ? [...d.revealed, oldOwner] : d.revealed;
          form.set({ owner: v, revealed: v ? base.filter((x) => x !== v) : base }, true);
        }}
        triggerClassName="flex items-center w-full text-left"
        triggerStyle={{ gap: 8, minHeight: 30, padding: '3px 8px 3px 9px', borderRadius: 8, border: `1px solid ${CK.hair}`, background: '#fff', cursor: 'pointer', fontSize: 12.5, fontWeight: 500, color: CK.ink, fontFamily: CK.font }}
        trigger={(
          <>
            <Dot color={ownerNow?.color ?? CK.inkSoft} dashed={!ownerNow} />
            <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{ownerNow ? ownerNow.name : d.owner ? 'Someone else' : 'Nobody'}</span>
            <ChevronDown size={14} strokeWidth={1.5} aria-hidden style={{ flex: 'none', color: CK.inkSoft }} />
          </>
        )}
      />
    </Field>
  );
  return (
    <Shell title={isNew ? 'Add a Unit' : 'Unit'} onClose={onClose}>
      {isNew && (
        <div className="flex items-center" style={{ gap: 8, marginBottom: 10 }}>
          {type ? <PictureDisc src={type.picture_url ?? null} size={24} /> : <KindGlyph kind={d.kind} size={20} />}
          <b style={{ fontSize: 13.5, overflowWrap: 'anywhere' }}>{type ? type.name : KIND_META[d.kind].label}</b>
        </div>
      )}
      <Field label="Name">
        <input
          style={fieldStyle} value={d.name} maxLength={120} autoFocus={isNew}
          onChange={(e) => form.set({ name: e.target.value })} onBlur={form.flush}
          onKeyDown={(e) => { if (e.key === 'Enter' && valid && !busy) { if (isNew) submit(); else form.flush(); } }}
        />
      </Field>
      {isNew ? (
        <>
          <div className="grid" style={{ gridTemplateColumns: '96px 1fr', gap: 8 }}>
            {amount}
            {ownerField}
          </div>
          {amountMsg}
          {more}
          {knownField}
        </>
      ) : (
        <>
          <div className="grid" style={{ gridTemplateColumns: '1fr 96px', gap: 8 }}>
            <Field label="Kind">
              <GSelect
                size="sm" value={type ? `c:${type.key}` : d.kind} aria-label="Kind"
                options={[...KIND_ORDER.map((k) => ({ value: k, label: KIND_META[k].label })), ...customTypes.map((t) => ({ value: `c:${t.key}`, label: t.name }))]}
                onChange={(v) => {
                  if (v.startsWith('c:')) {
                    const t = customTypes.find((x) => x.key === v.slice(2));
                    form.set({ kind: 'custom', customType: t?.key ?? null, sight: d.sight === null && typeof t?.sight_km === 'number' ? t.sight_km : d.sight }, true);
                  } else form.set({ kind: v as UnitKind, customType: null }, true);
                }}
              />
            </Field>
            {amount}
          </div>
          {amountMsg}
          {ownerField}
          <Field label="Sight range (km)">
            <input
              type="number" min={0} max={5000} inputMode="numeric" style={{ ...fieldStyle, padding: '6px 10px' }}
              placeholder={`${KIND_META[d.kind].sight} (usual for ${KIND_META[d.kind].label.toLowerCase()})`}
              value={d.sight === null ? '' : d.sight} onBlur={form.flush}
              onChange={(e) => form.set({ sight: e.target.value === '' ? null : Math.max(0, Math.min(5000, Math.round(Number(e.target.value) || 0))) })}
            />
            <p style={{ margin: '4px 0 0', fontSize: 12, color: CK.inkSoft }}>
              {d.kind === 'spy'
                ? 'You can also drag the round handle on its sight ring on the map. Spies are never spotted: only their own side, the crisis team and the sides ticked below can see one, even on their land or inside their sight range.'
                : 'You can also drag the round handle on its sight ring on the map. Other sides see this unit when it is inside one of their sight circles.'}
            </p>
          </Field>
          {more}
          {knownField}
          <Field label="Note for the crisis team">
            <textarea style={{ ...fieldStyle, minHeight: 56, resize: 'vertical' }} value={d.note} maxLength={600} onChange={(e) => form.set({ note: e.target.value })} onBlur={form.flush} />
          </Field>
        </>
      )}
      <div className="flex flex-wrap items-center" style={{ gap: 8 }}>
        {isNew && <Btn size="sm" disabled={busy || !valid} icon={<Check size={14} strokeWidth={1.5} />} onClick={submit}>Add unit</Btn>}
        {isNew && <Btn size="sm" tone="ghost" onClick={onClose}>Cancel</Btn>}
        {!isNew && onDelete && !confirm && (
          <Btn size="sm" tone="danger" disabled={busy} icon={<Trash2 size={14} strokeWidth={1.5} />} onClick={() => setConfirm(true)}>Delete</Btn>
        )}
        {!isNew && <SaveState status={form.status} />}
      </div>
      {!isNew && !valid && <p role="alert" style={{ margin: '6px 0 0', fontSize: 12, fontWeight: 600, color: CK.red }}>Give the unit a name to keep the changes.</p>}
      {confirm && onDelete && (
        <div style={{ marginTop: 10, padding: 10, borderRadius: 12, background: CK.well }}>
          <p style={{ margin: '0 0 8px', fontSize: 13, color: CK.ink }}>Remove this unit from the map?</p>
          <div className="flex" style={{ gap: 8 }}>
            <Btn size="sm" tone="red" disabled={busy} onClick={() => { form.discard(); onDelete(); }}>Yes, remove it</Btn>
            <Btn size="sm" tone="ghost" onClick={() => setConfirm(false)}>Keep it</Btn>
          </div>
        </div>
      )}
    </Shell>
  );
}

/** What a cabinet (or a delegate) is allowed to see about a unit. */
export function UnitViewer({ unit, cabinets, customTypes = [], revealed, onClose }: {
  unit: MapUnit; cabinets: PanelCabinet[]; customTypes?: CustomUnitType[];
  /** Set when the viewer sees this unit because it was revealed to them: "Revealed to you", or "Revealed to ExComm" for staff looking as a cabinet. */
  revealed?: string | null; onClose: () => void;
}) {
  const owner = cabinets.find((c) => c.id === unit.owner_cabinet_id);
  const type = customTypes.find((t) => t.key === unit.custom_type) ?? null;
  const picture = unitPictureOf(unit, customTypes);
  const details = unitDetailsOf(unit, customTypes);
  return (
    <Shell title={unit.name} onClose={onClose}>
      {picture && (
        <div className="flex justify-center" style={{ marginBottom: 12 }}>
          <PictureDisc src={picture} size={96} ring={owner?.color} />
        </div>
      )}
      {revealed && (
        <p className="inline-flex items-center" style={{ margin: '0 0 10px', gap: 6, padding: '4px 10px', borderRadius: 9, background: '#EED98A', color: CK.forest, fontSize: 12.5, fontWeight: 800 }}>
          <Eye size={14} strokeWidth={1.5} />{revealed}
        </p>
      )}
      <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 12px', fontSize: 13.5 }}>
        <dt style={{ color: CK.muted }}>Kind</dt><dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{type ? type.name : KIND_META[unit.kind].label}</dd>
        <dt style={{ color: CK.muted }}>Amount</dt><dd style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>{fmtAmount(unit.strength)}</dd>
        <dt style={{ color: CK.muted }}>Held by</dt>
        <dd className="flex items-center" style={{ margin: 0, gap: 6, overflowWrap: 'anywhere' }}>
          {owner ? (<><Dot color={owner.color} />{owner.name}</>) : 'Nobody'}
        </dd>
      </dl>
      {details && <p style={{ margin: '10px 0 0', fontSize: 13.5, color: CK.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{details}</p>}
    </Shell>
  );
}

function Confirm({ text, yes, busy, onYes, onNo }: { text: string; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div style={{ marginTop: 10, padding: 10, borderRadius: 12, background: CK.well }}>
      <p style={{ margin: '0 0 8px', fontSize: 13, color: CK.ink }}>{text}</p>
      <div className="flex flex-wrap" style={{ gap: 8 }}>
        <Btn size="sm" tone="red" disabled={busy} onClick={onYes}>{yes}</Btn>
        <Btn size="sm" tone="ghost" onClick={onNo}>Keep it</Btn>
      </div>
    </div>
  );
}

/** The details of a drawn territory that are saved with its outline. */
export interface TerritoryInfo { label: string; description: string }

/**
 * A selected country or drawn area: who holds it and, for staff with map power, how to reshape it. Like a map editor's
 * side card: the outline is changed on the map (corners, small dots on the sides, or the outline itself), the name and
 * description are typed here, and everything is kept as it is changed: there is no Save. Undo steps the last change back.
 * `detailed` outlines (many corners) are reshaped by pressing on the outline; simple ones also show corners.
 */
export function TerritoryCard({
  name, kind, owner, cabinets, editable, detailed, edited, busy, info, canUndo,
  onOwner, onUndo, onSave, onReset, onDelete, onClose,
}: {
  name: string; kind: 'country' | 'area'; owner: string | null; cabinets: PanelCabinet[]; editable: boolean; detailed: boolean;
  edited: boolean; busy: boolean;
  /** A drawn area's saved name and description (null for a country). */
  info: TerritoryInfo | null;
  canUndo: boolean;
  onOwner: (id: string | null) => void; onUndo: () => void; onSave: (info: TerritoryInfo | null) => void;
  onReset?: () => void; onDelete?: () => void; onClose: () => void;
}) {
  const [confirm, setConfirm] = useState<'reset' | 'delete' | null>(null);
  const form = useAutoSave<{ label: string; desc: string }>({ label: info?.label ?? '', desc: info?.description ?? '' }, {
    enabled: editable && kind === 'area' && !!info,
    norm: (v) => ({ label: v.label.trim(), desc: v.desc.trim() }),
    save: (v) => onSave({ label: v.label.trim(), description: v.desc.trim() }),
  });
  const holder = cabinets.find((c) => c.id === owner);
  return (
    <Shell title={kind === 'area' && (info?.label || '').trim() ? (info?.label ?? name) : name} onClose={onClose}>
      <p style={{ margin: '-6px 0 10px', fontSize: 12.5, fontWeight: 600, color: CK.muted }}>
        {kind === 'country' ? (edited ? 'Country, border changed in this crisis' : 'Country') : 'Drawn territory'}
      </p>
      {editable ? (
        <Field label="Held by">
          <OwnerPicker value={owner} cabinets={cabinets} withNobody disabled={busy} ariaLabel="Who holds this territory" onChange={onOwner} />
        </Field>
      ) : (
        <p className="flex items-center" style={{ margin: 0, gap: 6, fontSize: 13.5, color: CK.ink, overflowWrap: 'anywhere' }}>
          <span style={{ color: CK.muted }}>Held by</span>
          {holder ? (<><Dot color={holder.color} /><b>{holder.name}</b></>) : <b>Nobody</b>}
        </p>
      )}
      {kind === 'area' && editable && (
        <>
          <Field label="Name">
            <input style={fieldStyle} value={form.d.label} maxLength={ZONE_NAME_MAX} aria-label="Name" onChange={(e) => form.set({ label: e.target.value })} onBlur={form.flush} />
          </Field>
          <Field label="Description">
            <textarea style={{ ...fieldStyle, minHeight: 60, resize: 'vertical' }} value={form.d.desc} maxLength={2000} aria-label="Description" onChange={(e) => form.set({ desc: e.target.value })} onBlur={form.flush} />
          </Field>
        </>
      )}
      {kind === 'area' && !editable && (info?.description || '').trim() && (
        <p style={{ margin: '8px 0 0', fontSize: 13.5, color: CK.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{info?.description}</p>
      )}
      {editable && (
        <p style={{ margin: '0 0 10px', fontSize: 12.5, color: CK.inkSoft }}>
          {detailed
            ? 'To move the border, press on the outline and drag. It bends out or in from that point; pulling it outward extends this holder\'s land and cuts the new ground out of everyone else\'s. Everything is kept as you change it.'
            : 'Drag a white corner to move it, or drag a small dot on a side to add a corner there. Double-click a corner to remove it. Pulling outward extends this holder\'s land and cuts the new ground out of everyone else\'s. Everything is kept as you change it.'}
        </p>
      )}
      {editable && (
        <div className="flex flex-wrap items-center" style={{ gap: 8, marginBottom: confirm ? 0 : 2 }}>
          <Btn size="sm" tone="ghost" disabled={busy || !canUndo} icon={<Undo2 size={14} strokeWidth={1.5} />} onClick={onUndo}>Undo</Btn>
          {kind === 'area' && info && <SaveState status={form.status} />}
        </div>
      )}
      {editable && (onReset || onDelete) && !confirm && (
        <div className="flex flex-wrap" style={{ gap: 8, marginTop: 10 }}>
          {onReset && edited && (
            <Btn size="sm" tone="ghost" disabled={busy} icon={<RotateCcw size={14} strokeWidth={1.5} />} onClick={() => setConfirm('reset')}>Back to the real border</Btn>
          )}
          {onDelete && (
            <Btn size="sm" tone="danger" disabled={busy} icon={<Trash2 size={14} strokeWidth={1.5} />} onClick={() => setConfirm('delete')}>Delete</Btn>
          )}
        </div>
      )}
      {confirm === 'reset' && onReset && (
        <Confirm
          text="Put back the real border? Land it covers is taken back from whoever holds it now." yes="Yes, put it back" busy={busy}
          onYes={() => { setConfirm(null); onReset(); }} onNo={() => setConfirm(null)}
        />
      )}
      {confirm === 'delete' && onDelete && (
        <Confirm text="Remove this territory from the map?" yes="Yes, remove it" busy={busy} onYes={() => { form.discard(); onDelete(); }} onNo={() => setConfirm(null)} />
      )}
    </Shell>
  );
}

/** A state or province picked while the Regions layer is on: who holds it, and (with the map power) a way to hand it over. */
export function RegionCard({ name, owner, cabinets, editable, busy, onOwner, onClose }: {
  name: string; owner: string | null; cabinets: PanelCabinet[]; editable: boolean; busy: boolean; onOwner: (id: string | null) => void; onClose: () => void;
}) {
  const holder = cabinets.find((c) => c.id === owner);
  return (
    <Shell title={name} onClose={onClose}>
      <p style={{ margin: '-6px 0 10px', fontSize: 12.5, fontWeight: 600, color: CK.muted }}>State or province</p>
      {editable ? (
        <Field label="Held by">
          <OwnerPicker value={owner} cabinets={cabinets} withNobody disabled={busy} ariaLabel="Who holds this region" onChange={onOwner} />
        </Field>
      ) : (
        <p className="flex items-center" style={{ margin: 0, gap: 6, fontSize: 13.5, color: CK.ink, overflowWrap: 'anywhere' }}>
          <span style={{ color: CK.muted }}>Held by</span>
          {holder ? (<><Dot color={holder.color} /><b>{holder.name}</b></>) : <b>Nobody</b>}
        </p>
      )}
    </Shell>
  );
}

/** Borders tool: a new territory being drawn on the map, then who holds it. */
export function NewTerritoryPanel({
  phase, owner, ownerHint, canSave, pointCount, minPoints, cabinets, busy, canUndo, onOwner, onUndo, onFinish, onSave, onClose,
}: {
  phase: 'draw' | 'refine'; owner: string | null | undefined; ownerHint?: string; canSave: boolean; pointCount: number; minPoints: number; cabinets: PanelCabinet[]; busy: boolean;
  canUndo: boolean;
  onOwner: (id: string | null) => void; onUndo: () => void; onFinish: () => void; onSave: () => void; onClose: () => void;
}) {
  const ownerPick = (
    <Field label="Held by">
      <OwnerPicker value={owner} cabinets={cabinets} withNobody ariaLabel="Who holds this land" onChange={onOwner} />
    </Field>
  );
  if (phase === 'draw') {
    return (
      <Shell title="New Territory" onClose={onClose}>
        <p style={{ margin: '0 0 10px', fontSize: 13, color: CK.inkSoft }}>
          Press and drag on the map to draw the outline freehand: it stays open while you draw and letting go closes it. Or click points one by one, then click the first point or double-click to close the shape.
        </p>
        <p style={{ margin: '0 0 10px', fontSize: 13.5 }}>
          <b style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>{pointCount}</b> <span style={{ color: CK.inkSoft }}>{pointCount === 1 ? 'point' : 'points'}</span>
        </p>
        <div className="flex flex-wrap" style={{ gap: 8 }}>
          <Btn size="sm" disabled={pointCount < minPoints} icon={<Check size={14} strokeWidth={1.5} />} onClick={onFinish}>Close the shape</Btn>
          <Btn size="sm" tone="ghost" disabled={pointCount === 0} icon={<Undo2 size={14} strokeWidth={1.5} />} onClick={onUndo}>Undo point</Btn>
          <Btn size="sm" tone="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </Shell>
    );
  }
  return (
    <Shell title="New Territory" onClose={onClose}>
      {ownerPick}
      {ownerHint && <p style={{ margin: '0 0 8px', fontSize: 12.5, fontWeight: 600, color: CK.ink }}>{ownerHint}</p>}
      <p style={{ margin: '0 0 10px', fontSize: 12.5, color: CK.inkSoft }}>
        Drag a corner to move it, or drag a small dot on a side to add a corner. Double-click a corner to remove it. Land it covers is taken from whoever holds it now.
      </p>
      <div className="flex flex-wrap items-center" style={{ gap: 8 }}>
        <Btn size="sm" disabled={busy || !canSave} icon={<Check size={14} strokeWidth={1.5} />} onClick={onSave}>Save territory</Btn>
        <Btn size="sm" tone="ghost" onClick={onClose}>Cancel</Btn>
        <Btn size="sm" tone="ghost" disabled={!canUndo} icon={<Undo2 size={14} strokeWidth={1.5} />} onClick={onUndo}>Undo</Btn>
      </div>
    </Shell>
  );
}

// ─────────── Zones ───────────

export interface ZoneForm {
  name: string;
  /** A zone type id, or null for no type. */
  type: string | null;
  /** Used only when there is no type. */
  color: string;
  description: string;
  vis: 'public' | 'cabinets' | 'staff';
  revealed: string[];
  /** The cabinet that controls the zone; null is nobody. */
  owner: string | null;
}

/** A zone's visibility as the database columns hold it. */
export function zoneVisibility(f: Pick<ZoneForm, 'vis' | 'revealed'>): { public: boolean; revealed_to: string[] } {
  return f.vis === 'public' ? { public: true, revealed_to: [] } : { public: false, revealed_to: f.vis === 'cabinets' ? f.revealed : [] };
}

export function zoneFormOf(z: MapShape, types: ZoneType[]): ZoneForm {
  const typed = z.zone_type && types.some((t) => t.id === z.zone_type) ? z.zone_type : null;
  return {
    name: z.label ?? '', type: typed, color: z.color ?? ZONE_NO_TYPE_COLOR, description: z.description ?? '',
    vis: z.public ? 'public' : z.revealed_to.length ? 'cabinets' : 'staff', revealed: z.revealed_to, owner: z.owner_cabinet_id ?? null,
  };
}

/** The colour a zone is drawn in: its type's, else its own. */
export function zoneColorOf(z: Pick<MapShape, 'zone_type' | 'color'>, types: ZoneType[]): string {
  return types.find((t) => t.id === z.zone_type)?.color ?? z.color ?? ZONE_NO_TYPE_COLOR;
}

function Swatch({ color, size = 12 }: { color: string; size?: number }) {
  return <i aria-hidden style={{ display: 'inline-block', width: size, height: size, borderRadius: 4, flex: 'none', background: `${color}33`, border: `2px dashed ${color}`, boxSizing: 'border-box' }} />;
}

/** The 20 colours a zone without a type can take. */
function Palette({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Zone colour" className="flex flex-wrap" style={{ gap: 6 }}>
      {ZONE_COLORS.map((c) => (
        <HoverHint key={c} text={c}><button type="button" role="radio" aria-checked={c.toLowerCase() === value.toLowerCase()} aria-label={c} onClick={() => onChange(c)}
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
          style={{
            width: 22, height: 22, borderRadius: 7, border: 0, cursor: 'pointer', background: c, flex: 'none',
            boxShadow: c.toLowerCase() === value.toLowerCase() ? `0 0 0 2px #fff, 0 0 0 4px ${CK.ink}` : 'none',
          }}
        /></HoverHint>
      ))}
    </div>
  );
}

/**
 * A zone being drawn, or an existing zone being edited: the outline is changed on the map, the name, type, description and
 * who sees it are set here. A new zone is kept with Save zone; an existing one is kept as it is changed (no Save), and Done closes it.
 */
export function ZoneEditor({
  isNew, phase, initial, types, cabinets, pointCount, minPoints, canUndo, busy, infoOnly, onRedraw,
  onColor, onUndo, onFinish, onSave, onInfo, onCancel, onDelete,
}: {
  isNew: boolean; phase: 'draw' | 'refine'; initial: ZoneForm; types: ZoneType[]; cabinets: PanelCabinet[]; pointCount: number; minPoints: number;
  canUndo: boolean; busy: boolean;
  /** The zone's shape has several pieces or holes: its details can be edited here, its outline cannot. */
  infoOnly?: boolean;
  /** Starts the outline again from nothing (drawn freehand or point by point). */
  onRedraw?: () => void;
  /** The colour the zone is drawn in now (so the map's preview follows the type or the swatch). */
  onColor: (c: string) => void;
  onUndo: () => void; onFinish: () => void; onSave: (f: ZoneForm) => void;
  /** An existing zone's details were changed: keep them (the outline is kept by the map as it is reshaped). */
  onInfo: (f: ZoneForm) => void | Promise<void>;
  onCancel: () => void; onDelete?: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const detailsOk = (v: ZoneForm) => v.name.trim().length > 0 && (v.vis !== 'cabinets' || v.revealed.length > 0);
  const form = useAutoSave<ZoneForm>(initial, {
    enabled: !isNew && phase === 'refine', ready: detailsOk, save: onInfo,
    norm: (v) => ({ ...v, name: v.name.trim(), description: v.description.trim(), revealed: [...v.revealed].sort() }),
  });
  const f = form.d;
  const setF = (next: ZoneForm, quick = true) => form.set(next, quick);
  const type = types.find((t) => t.id === f.type) ?? null;
  const color = type?.color ?? f.color;
  useEffect(() => { onColor(color); }, [color, onColor]);
  const valid = detailsOk(f) && pointCount >= minPoints;
  const title = isNew ? 'New Zone' : 'Zone';

  if (phase === 'draw') {
    return (
      <Shell title={title} onClose={onCancel}>
        <p style={{ margin: '0 0 10px', fontSize: 13, color: CK.inkSoft }}>
          Press and drag on the map to draw the outline freehand: it stays open while you draw and letting go closes it. Or click points one by one, then click the first point or double-click to close the shape.
        </p>
        <p style={{ margin: '0 0 10px', fontSize: 13.5 }}>
          <b style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>{pointCount}</b> <span style={{ color: CK.inkSoft }}>{pointCount === 1 ? 'point' : 'points'}</span>
        </p>
        <div className="flex flex-wrap" style={{ gap: 8 }}>
          <Btn size="sm" disabled={pointCount < minPoints} icon={<Check size={14} strokeWidth={1.5} />} onClick={onFinish}>Close the shape</Btn>
          <Btn size="sm" tone="ghost" disabled={pointCount === 0} icon={<Undo2 size={14} strokeWidth={1.5} />} onClick={onUndo}>Undo point</Btn>
          <Btn size="sm" tone="ghost" onClick={onCancel}>Cancel</Btn>
        </div>
      </Shell>
    );
  }

  return (
    <Shell title={title} onClose={onCancel}>
      <Field label="Name">
        <input
          style={fieldStyle} value={f.name} maxLength={ZONE_NAME_MAX} aria-label="Zone name" autoFocus={isNew}
          onChange={(e) => setF({ ...f, name: e.target.value }, false)} onBlur={form.flush}
        />
      </Field>
      <Field label="Description">
        <textarea
          style={{ ...fieldStyle, fontSize: 15, lineHeight: 1.45, minHeight: 84, resize: 'vertical' }} rows={3} value={f.description} maxLength={2000}
          aria-label="Zone description" onChange={(e) => setF({ ...f, description: e.target.value }, false)} onBlur={form.flush}
        />
      </Field>
      <Field label="Controlled by">
        <OwnerPicker value={f.owner} cabinets={cabinets} withNobody ariaLabel="Who controls this zone" onChange={(id) => setF({ ...f, owner: id })} />
      </Field>
      <Field label="Seen by">
        <div role="radiogroup" aria-label="Who sees this zone" className="flex flex-wrap" style={{ background: CK.well, borderRadius: 11, padding: 3, gap: 2 }}>
          {([['public', 'Everyone'], ['cabinets', 'Chosen cabinets'], ['staff', 'Staff only']] as const).map(([v, l]) => (
            <button
              key={v} type="button" role="radio" aria-checked={f.vis === v} onClick={() => setF({ ...f, vis: v })}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
              style={{
                border: 0, padding: '5px 10px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: CK.font,
                background: f.vis === v ? CK.card : 'transparent', color: f.vis === v ? CK.forest : CK.inkSoft, boxShadow: f.vis === v ? CK.shadowSm : 'none',
              }}
            >
              {l}
            </button>
          ))}
        </div>
        {f.vis === 'cabinets' && (
          <div style={{ marginTop: 6 }}>
            {cabinets.filter((c) => !c.party).map((c) => (
              <CheckRow key={c.id} label={c.name} color={c.color} checked={f.revealed.includes(c.id)} onChange={(on) => setF({ ...f, revealed: toggled(f.revealed, c.id, on) })} />
            ))}
            {f.revealed.length === 0 && <p style={{ margin: '4px 0 0', fontSize: 12, color: CK.red, fontWeight: 600 }}>Choose at least one cabinet.</p>}
          </div>
        )}
      </Field>
      {!isNew && !infoOnly && onRedraw && (
        <Field label="Outline">
          <Btn size="sm" tone="ghost" icon={<Pencil size={14} strokeWidth={1.5} />} onClick={onRedraw}>Redraw the outline</Btn>
        </Field>
      )}
      <Field label="Colour">
        <Palette value={color} onChange={(c) => setF({ ...f, color: c, type: null })} />
      </Field>
      <p style={{ margin: '0 0 10px', fontSize: 12.5, color: CK.inkSoft }}>
        {isNew ? 'Drag a white corner to move it, a small dot on a side to add a corner, or the Move handle to carry the whole zone. ' : ''}A zone never changes who holds the land.
      </p>
      <div className="flex flex-wrap items-center" style={{ gap: 8 }}>
        {isNew && <Btn size="sm" disabled={busy || !valid} icon={<Check size={14} strokeWidth={1.5} />} onClick={() => onSave(f)}>Save zone</Btn>}
        <Btn size="sm" tone="ghost" onClick={onCancel}>{isNew ? 'Cancel' : 'Done'}</Btn>
        <Btn size="sm" tone="ghost" disabled={!canUndo} icon={<Undo2 size={14} strokeWidth={1.5} />} onClick={onUndo}>Undo</Btn>
        {!isNew && onDelete && !confirm && (
          <Btn size="sm" tone="danger" disabled={busy} icon={<Trash2 size={14} strokeWidth={1.5} />} onClick={() => setConfirm(true)}>Delete</Btn>
        )}
        {!isNew && <SaveState status={form.status} />}
      </div>
      {!isNew && !detailsOk(f) && <p role="alert" style={{ margin: '6px 0 0', fontSize: 12, fontWeight: 600, color: CK.red }}>Give the zone a name, and choose a cabinet if it is seen by chosen cabinets, to keep the changes.</p>}
      {confirm && onDelete && <Confirm text="Remove this zone from the map?" yes="Yes, remove it" busy={busy} onYes={() => { form.discard(); onDelete(); }} onNo={() => setConfirm(false)} />}
    </Shell>
  );
}

/** A zone's card for everyone who can see it: its name and description. Staff can open it for editing. */
export function ZoneInfoCard({ zone, cabinets, staff, canEdit, canControl, onControl, onEdit, onClose }: {
  zone: MapShape; cabinets: PanelCabinet[]; staff: boolean; canEdit: boolean;
  /** Staff with map power can change who controls the zone with one click. */
  canControl: boolean; onControl: (id: string | null) => void;
  onEdit: () => void; onClose: () => void;
}) {
  const controller = cabinets.find((c) => c.id === zone.owner_cabinet_id) ?? null;
  const seen = zone.public ? 'Everyone' : zone.revealed_to.length
    ? zone.revealed_to.map((id) => cabinets.find((c) => c.id === id)?.name ?? 'A cabinet').join(', ') : 'Staff only';
  return (
    <Shell title={zone.label?.trim() || 'Zone'} onClose={onClose}>
      {zone.description?.trim() ? (
        <p style={{ margin: '0 0 10px', fontSize: 13.5, color: CK.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{zone.description}</p>
      ) : canEdit ? (
        <p style={{ margin: '0 0 10px', fontSize: 13.5, color: CK.muted }}>No description yet. Press Edit zone to add one.</p>
      ) : null}
      {canControl ? (
        <Field label="Controlled by">
          <OwnerPicker value={zone.owner_cabinet_id ?? null} cabinets={cabinets} withNobody ariaLabel="Who controls this zone" onChange={onControl} />
        </Field>
      ) : controller ? (
        <p className="flex items-center" style={{ margin: '0 0 10px', gap: 6, fontSize: 13.5, color: CK.ink, overflowWrap: 'anywhere' }}>
          <span style={{ color: CK.muted }}>Controlled by</span><Dot color={controller.color} /><b>{controller.name}</b>
        </p>
      ) : null}
      {staff && (
        <p style={{ margin: '0 0 10px', fontSize: 12.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}><span style={{ color: CK.muted }}>Seen by</span> {seen}</p>
      )}
      {canEdit && <Btn size="sm" tone="ghost" icon={<Pencil size={14} strokeWidth={1.5} />} onClick={onEdit}>Edit zone</Btn>}
    </Shell>
  );
}

/** The Zones tool with nothing selected: every zone you can see, and a way to draw a new one. */
export function ZonesPanel({ zones, types, cabinets, onDraw, onPick, onClose }: {
  zones: MapShape[]; types: ZoneType[]; cabinets: PanelCabinet[]; onDraw: () => void; onPick: (id: string) => void; onClose: () => void;
}) {
  return (
    <Shell title="Zones" onClose={onClose}>
      <p style={{ margin: '0 0 10px', fontSize: 13, color: CK.inkSoft }}>
        Zones sit on top of the map and are not territory: they never cut or merge anyone&apos;s land and may overlap. Click a zone to see it.
      </p>
      <div style={{ margin: '0 0 10px' }}>
        <Btn size="sm" icon={<Plus size={14} strokeWidth={1.5} />} onClick={onDraw}>Draw a new zone</Btn>
      </div>
      {zones.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: CK.muted }}>No zones yet.</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
          {zones.map((z) => {
            const ctl = cabinets.find((c) => c.id === z.owner_cabinet_id);
            return (
              <li key={z.id}>
                <button
                  type="button" onClick={() => onPick(z.id)}
                  className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] flex items-start w-full text-left"
                  style={{ gap: 8, border: 0, background: 'transparent', padding: '6px 6px', borderRadius: 9, cursor: 'pointer', fontFamily: CK.font }}
                >
                  <span style={{ marginTop: 3 }}><Swatch color={zoneColorOf(z, types)} /></span>
                  <span style={{ minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: 13.5, color: CK.ink, overflowWrap: 'anywhere' }}>{z.label?.trim() || 'Zone'}</b>
                    <span style={{ display: 'block', fontSize: 12, color: CK.inkSoft, overflowWrap: 'anywhere' }}>
                      {[ctl ? `Controlled by ${ctl.short}` : '', z.public ? '' : z.revealed_to.length ? 'Some cabinets' : 'Staff only'].filter(Boolean).join(' · ') || 'Everyone'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Shell>
  );
}

/** A character standing on the map (staff only): who they are. */
export function CharacterCard({ character, cabinet, onClose }: { character: Character; cabinet: PanelCabinet | null; onClose: () => void }) {
  const status = character.status !== 'active' ? character.status.charAt(0).toUpperCase() + character.status.slice(1) : null;
  return (
    <Shell title={character.name} onClose={onClose}>
      <div className="flex items-start" style={{ gap: 12 }}>
        <span
          aria-hidden
          style={{
            width: 52, height: 52, borderRadius: '50%', flex: 'none', overflow: 'hidden', boxSizing: 'border-box',
            border: `3px solid ${cabinet?.color ?? CK.inkSoft}`, background: cabinet?.color ?? CK.inkSoft, display: 'grid', placeItems: 'center',
          }}
        >
          {character.picture_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={character.picture_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : <span style={{ color: '#fff', fontWeight: 800, fontSize: 18 }}>{character.name.trim().charAt(0).toUpperCase()}</span>}
        </span>
        <div className="min-w-0" style={{ fontSize: 13.5 }}>
          {character.title && <p style={{ margin: '0 0 4px', color: CK.inkSoft, overflowWrap: 'anywhere' }}>{character.title}</p>}
          <p className="flex items-center" style={{ margin: 0, gap: 6, overflowWrap: 'anywhere' }}>
            {cabinet ? (<><Dot color={cabinet.color} />{cabinet.name}</>) : <span style={{ color: CK.muted }}>No cabinet</span>}
          </p>
          {character.location && <p style={{ margin: '4px 0 0', color: CK.muted, overflowWrap: 'anywhere' }}>{character.location}</p>}
          {status && <p style={{ margin: '4px 0 0', fontWeight: 700, color: CK.red }}>{status}</p>}
        </div>
      </div>
    </Shell>
  );
}
