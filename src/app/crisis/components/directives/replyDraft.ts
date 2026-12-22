// Gavelling Crisis: the reply being written is saved on this device, one draft per directive,
// restored when the directive is opened again and cleared once the reply is sent. The draft holds
// the outcome, the text AND everything the reply will change when it is sent (resources, units,
// borders, characters, a newsflash). Nothing in it is written to the crisis until Send reply.
import type { CharacterStatus, DirectiveOutcome } from '@/lib/crisis/types';
import { emptySet, setSize, type EditSet } from '../map/mapEdits';

/** A unit's staged change: a new place, a new amount, or both. */
export interface UnitStage { lng?: number; lat?: number; strength?: number }
export interface NewsStage {
  title: string; body: string; source: string; audience: string;
  /** The picture (banner) and the attached file, uploaded as they are picked; they only go out with the news when the reply is sent. */
  bannerUrl?: string | null; fileUrl?: string | null; fileName?: string | null;
}

/** The kinds of card the side panel can hold. */
export type EffectCardKind = 'resources' | 'unit' | 'border' | 'character' | 'move' | 'news';

/**
 * One card in "What happens when you send". It only remembers WHAT it is about; what it changes is
 * staged in the maps below (resources, units, regions, characters, news), so the send reads those.
 * target: resources `cab:<id>` or `char:<id>` ('' = the author's cabinet), unit id, country key,
 * character id (a status card) or character id (a map move card); news has none.
 */
export interface EffectCard { id: string; kind: EffectCardKind; target: string }

export interface ShareStage { type: string; cabinet: string; other: string; delta: number }

export interface EffectsDraft {
  /** The cards on the panel, in the order they were added. */
  cards: EffectCard[];
  /** Resource id to the CHANGE (not the new amount). */
  resources: Record<string, number>;
  /** A slice of a shared total, by the resource id of the cabinet the card is about: how much it gains (minus = loses), and who the other
   *  side is ('' = nobody). */
  shares: Record<string, ShareStage>;
  /** Unit id to what changes about it. */
  units: Record<string, UnitStage>;
  /** Country key to the cabinet that holds it from now on; null is nobody. */
  regions: Record<string, string | null>;
  /** Character id to the new status. */
  characters: Record<string, { status: CharacterStatus; note: string }>;
  news: NewsStage | null;
  /** Character id to the exact spot the reply moves them to on the map (a "Move a character" card). */
  chars: Record<string, { lng: number; lat: number }>;
  /**
   * Changes to the map's territories made on the big map: country outlines and holders, drawn areas. They go out
   * inside the answer itself (effects.map), applied by the database in the same transaction.
   */
  map: EditSet | null;
}

export interface ReplyDraft { outcome: DirectiveOutcome | null; reply: string; effects: EffectsDraft }

export const STAGEABLE_STATUSES: CharacterStatus[] = ['active', 'arrested', 'dead', 'missing'];

export const emptyEffects = (): EffectsDraft => ({ cards: [], resources: {}, shares: {}, units: {}, regions: {}, characters: {}, news: null, chars: {}, map: null });

export const newCardId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** How many things the reply will change (a newsflash with no title is not one yet). */
export function countChanges(e: EffectsDraft): number {
  return Object.keys(e.resources).length + Object.keys(e.shares).length + Object.keys(e.units).length + Object.keys(e.regions).length
    + Object.keys(e.characters).length + Object.keys(e.chars).length + (e.news && e.news.title.trim() ? 1 : 0) + setSize(e.map);
}

const OUTCOMES = ['approved', 'partial', 'denied', 'clarify', 'later'] as const;
const keyOf = (crisisId: string, directiveId: string) => `gavelling-crisis-reply-draft:${crisisId}:${directiveId}`;
const prefixOf = (crisisId: string) => `gavelling-crisis-reply-draft:${crisisId}:`;
/** Fired on this window whenever a reply draft is saved or removed, so a list of drafts can refresh at once. */
export const REPLY_DRAFTS_EVENT = 'gavelling-crisis-reply-drafts';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** A stored map edit set, read leniently: anything that is not shaped like one is dropped. */
function parseMap(raw: unknown): EditSet | null {
  if (!isObj(raw)) return null;
  const out = emptySet();
  for (const r of arr(raw.regions)) {
    if (isObj(r) && typeof r.key === 'string' && (r.owner_cabinet_id === null || typeof r.owner_cabinet_id === 'string') && (r.geometry === null || isObj(r.geometry))) {
      out.regions.push({ key: r.key, owner_cabinet_id: r.owner_cabinet_id as string | null, geometry: r.geometry as EditSet['regions'][number]['geometry'] });
    }
  }
  for (const r of arr(raw.shapes)) if (isObj(r) && typeof r.id === 'string' && isObj(r.geometry)) out.shapes.push({ id: r.id, geometry: r.geometry as EditSet['shapes'][number]['geometry'] });
  for (const r of arr(raw.owners)) if (isObj(r) && typeof r.id === 'string' && (r.owner_cabinet_id === null || typeof r.owner_cabinet_id === 'string')) out.owners.push({ id: r.id, owner_cabinet_id: r.owner_cabinet_id as string | null });
  for (const r of arr(raw.removeShapes)) if (typeof r === 'string') out.removeShapes.push(r);
  for (const r of arr(raw.addShapes)) if (isObj(r) && typeof r.id === 'string' && isObj(r.geometry) && (r.kind === 'area' || r.kind === 'line')) out.addShapes.push(r as unknown as EditSet['addShapes'][number]);
  const info = arr(raw.shapeInfo).filter((r) => isObj(r) && typeof r.id === 'string');
  if (info.length) out.shapeInfo = info as unknown as EditSet['shapeInfo'];
  return setSize(out) ? out : null;
}

function parseEffects(raw: unknown): EffectsDraft {
  const out = emptyEffects();
  if (!isObj(raw)) return out;
  if (isObj(raw.resources)) for (const [k, v] of Object.entries(raw.resources)) { const n = num(v); if (n !== undefined && n !== 0) out.resources[k] = n; }
  if (isObj(raw.shares)) {
    for (const [k, v] of Object.entries(raw.shares)) {
      if (!isObj(v) || typeof v.type !== 'string' || typeof v.cabinet !== 'string' || typeof v.other !== 'string') continue;
      const delta = num(v.delta);
      if (delta) out.shares[k] = { type: v.type, cabinet: v.cabinet, other: v.other, delta };
    }
  }
  if (isObj(raw.units)) {
    for (const [k, v] of Object.entries(raw.units)) {
      if (!isObj(v)) continue;
      const s: UnitStage = { lng: num(v.lng), lat: num(v.lat), strength: num(v.strength) };
      if ((s.lng !== undefined && s.lat !== undefined) || s.strength !== undefined) out.units[k] = s;
    }
  }
  if (isObj(raw.regions)) for (const [k, v] of Object.entries(raw.regions)) { if (v === null || typeof v === 'string') out.regions[k] = v; }
  if (isObj(raw.characters)) {
    for (const [k, v] of Object.entries(raw.characters)) {
      if (!isObj(v)) continue;
      const status = STAGEABLE_STATUSES.find((s) => s === v.status);
      if (status) out.characters[k] = { status, note: typeof v.note === 'string' ? v.note : '' };
    }
  }
  if (isObj(raw.news)) {
    const n = raw.news;
    out.news = {
      title: typeof n.title === 'string' ? n.title : '', body: typeof n.body === 'string' ? n.body : '',
      source: typeof n.source === 'string' ? n.source : '', audience: typeof n.audience === 'string' ? n.audience : '',
      bannerUrl: typeof n.bannerUrl === 'string' && n.bannerUrl ? n.bannerUrl : null,
      fileUrl: typeof n.fileUrl === 'string' && n.fileUrl ? n.fileUrl : null,
      fileName: typeof n.fileName === 'string' && n.fileName ? n.fileName : null,
    };
  }
  if (isObj(raw.chars)) {
    for (const [k, v] of Object.entries(raw.chars)) {
      if (!isObj(v)) continue;
      const lng = num(v.lng); const lat = num(v.lat);
      if (lng !== undefined && lat !== undefined) out.chars[k] = { lng, lat };
    }
  }
  out.map = parseMap(raw.map);
  const CARD_KINDS: EffectCardKind[] = ['resources', 'unit', 'border', 'character', 'move', 'news'];
  if (Array.isArray(raw.cards)) {
    for (const c of raw.cards) {
      if (!isObj(c) || typeof c.id !== 'string') continue;
      const kind = CARD_KINDS.find((k) => k === c.kind);
      if (kind) out.cards.push({ id: c.id, kind, target: typeof c.target === 'string' ? c.target : '' });
    }
  } else {
    // A draft from before the cards: one card for everything that was staged.
    if (Object.keys(out.resources).length) out.cards.push({ id: newCardId(), kind: 'resources', target: '' });
    for (const k of Object.keys(out.units)) out.cards.push({ id: newCardId(), kind: 'unit', target: k });
    for (const k of Object.keys(out.regions)) out.cards.push({ id: newCardId(), kind: 'border', target: k });
    for (const k of Object.keys(out.characters)) out.cards.push({ id: newCardId(), kind: 'character', target: k });
    for (const k of Object.keys(out.chars)) out.cards.push({ id: newCardId(), kind: 'move', target: k });
    if (out.news) out.cards.push({ id: newCardId(), kind: 'news', target: '' });
    if (out.map) out.cards.push({ id: newCardId(), kind: 'border', target: '' });
  }
  return out;
}

export function readReplyDraft(crisisId: string, directiveId: string): ReplyDraft | null {
  try {
    const raw = window.localStorage.getItem(keyOf(crisisId, directiveId));
    if (!raw) return null;
    return parseStored(raw);
  } catch {
    return null;
  }
}

function parseStored(raw: string): ReplyDraft | null {
  try {
    const v = JSON.parse(raw) as Partial<ReplyDraft> & { effects?: unknown };
    const reply = typeof v.reply === 'string' ? v.reply : '';
    const outcome = OUTCOMES.find((o) => o === v.outcome) ?? null;
    const effects = parseEffects(v.effects);
    return reply || outcome || countChanges(effects) > 0 || effects.news || effects.cards.length ? { outcome, reply, effects } : null;
  } catch {
    return null;
  }
}

/** Saves the draft, or removes it when there is nothing to keep. Returns whether a draft is now stored. */
export function writeReplyDraft(crisisId: string, directiveId: string, draft: ReplyDraft | null): boolean {
  try {
    const empty = !draft || (!draft.reply.trim() && !draft.outcome && countChanges(draft.effects) === 0 && !draft.effects.news && draft.effects.cards.length === 0);
    if (empty) {
      window.localStorage.removeItem(keyOf(crisisId, directiveId));
      announce();
      return false;
    }
    // When it was saved is stored beside the draft, so "My drafts" can list the newest first.
    window.localStorage.setItem(keyOf(crisisId, directiveId), JSON.stringify({ ...draft, savedAt: Date.now() }));
    announce();
    return true;
  } catch {
    return false;
  }
}

function announce() {
  try { window.dispatchEvent(new Event(REPLY_DRAFTS_EVENT)); } catch { /* no window: nothing to tell */ }
}

export interface StoredReplyDraft { directiveId: string; draft: ReplyDraft; savedAt: number }

/** Every unsent reply draft of this crisis kept on this device, newest first (drafts saved before the time was stored come last). */
export function listReplyDrafts(crisisId: string): StoredReplyDraft[] {
  const out: StoredReplyDraft[] = [];
  try {
    const prefix = prefixOf(crisisId);
    const ls = window.localStorage;
    for (let i = 0; i < ls.length; i += 1) {
      const key = ls.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const raw = ls.getItem(key);
      if (!raw) continue;
      const draft = parseStored(raw);
      if (!draft) continue;
      let savedAt = 0;
      try { const t = (JSON.parse(raw) as { savedAt?: unknown }).savedAt; if (typeof t === 'number' && Number.isFinite(t)) savedAt = t; } catch { /* keep 0 */ }
      out.push({ directiveId: key.slice(prefix.length), draft, savedAt });
    }
  } catch { /* storage blocked: no list */ }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}
