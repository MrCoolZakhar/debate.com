'use client';

// ── The Gavelling Advent Calendar (owner, 1 Dec 2026) ─────────────────────────
//
// One door a day from 1 to 24 December 2026; the calendar stays open until
// 06:00 UTC on 1 January 2027 (Christian and Peter, 15 Dec 2026: no new gift
// after the 24th, but people can still look at it and open what they missed;
// it no longer pops up by itself from 25 December). The pop-up is
// src/components/advent/AdventGate.tsx (root layout); the database draws the
// prize, builds the card and grants credits or Unlimited in one step
// (scratch-advent-calendar.sql: advent_my_days, advent_open_day,
// advent_set_gavel_name). The browser only reveals what the database answered.
// `?advent_preview=1` shows the calendar with a made-up draw that grants
// nothing, for checking the look before the SQL is applied.

import { getFreshAuthedClient } from '@/lib/supabase-auth';

export const ADVENT_YEAR = 2026;
export const ADVENT_DAYS = 24;
/** The hour (UTC) a door unlocks, with that day's MUNillion game (owner, 3 Dec 2026). */
export const ADVENT_SWITCH_HOUR_UTC = 6;

export type AdventPrize = 'none' | 'credit_1' | 'credits_3' | 'unlimited_month' | 'voucher_10' | 'voucher_50' | 'gavel' | 'free_mun_year';
export type AdventSymbol = Exclude<AdventPrize, 'none'>;

/** What a special door holds (advent_special_doors): doors 4 and 16 are Competitive MUNillion (owner, 3 Dec 2026; round 2 on door 16, 15 Dec 2026). */
export interface CompetitiveDoor {
  game: number;
  seconds: number;
  playUrl: string;
  prizes: { places: string; prize: string }[];
}

/** Door 5 is Peter's wallpapers (owners, 4 Dec 2026): its data is the bucket, the list lives in adventWallpapers.ts. */
export type AdventDoorKind = 'scratch' | 'munillion_competitive' | 'wallpapers' | 'discount_wheel' | 'gift_credit' | 'sponsored_day' | 'free_guides' | 'marketing_sale' | 'ambassadors' | 'worldmun_wheel' | 'unlimited_lifetime' | 'stickers' | 'mun_wordle' | 'crisis_launch';

/** Gift 8: the 1-credit gift the person was given to send (a draft in gifts, source platform). */
export interface GiftCreditDoor { giftId: string | null; state: 'ready' | 'sent' | 'expired'; to: string | null; expiresAt: string }
/** Gifts 10 and 21: the day the gift runs. */
export interface GiftWindow { startsAt: string; endsAt: string }

/** Door 6 (owners, 5 Dec 2026): the server draws the discount; the wheel only shows it. */
export interface DiscountWheelDoor {
  /** 10, 20, 30, 40, 50 or 80; null when the server sent none. */
  pct: number | null;
  endsAt: string | null;
}
export const WHEEL_PCTS = [10, 20, 30, 40, 50, 80] as const;
/** Gift 15, the Harvard WorldMUN wheel (prompt 108): 100 is a free ticket. */
export const WORLDMUN_WHEEL_PCTS = [10, 30, 50, 100] as const;
export const WORLDMUN_WHEEL_DOOR = 15;

export interface AdventDraw {
  day: number;
  prize: AdventPrize;
  cells: AdventSymbol[];
  gavelName: string | null;
  kind: AdventDoorKind;
  special: CompetitiveDoor | null;
  /** Door 6 only. */
  wheel?: DiscountWheelDoor | null;
  /** Gift 8 only. */
  giftCredit?: GiftCreditDoor | null;
  /** Gifts 10 and 21 only. */
  window?: GiftWindow | null;
  /** Gift 12 only: when ambassador applications close. */
  closesAt?: string | null;
  preview?: boolean;
}

/** The tag a special door shows while it is today's and not opened. */
export const SPECIAL_DOOR_TAGS: Record<number, string> = { 4: 'COMPETITIVE', 5: 'WALLPAPERS', 6: 'BIG DISCOUNT DAY', 8: 'GIFT DAY', 10: 'FREE DAY', 12: 'AMBASSADORS', 14: 'MARKETING', 15: 'WORLDMUN', 16: 'COMPETITIVE', 17: 'STICKERS', 20: 'UNLIMITED', 21: 'FREE GUIDES', 23: 'WORD GAME', 24: 'MERRY CRISIS' };

/** The door that holds the wallpapers (it opens as a gift box, not a scratch card). */
export const WALLPAPERS_DOOR = 5;

/** The door that holds the Christmas discount wheel. */
export const DISCOUNT_WHEEL_DOOR = 6;
/** Gift 8 (a credit to give), gift 10 (sponsored applications day), gift 21 (free guides day). */
export const GIFT_CREDIT_DOOR = 8;
export const SPONSORED_DOOR = 10;
export const FREE_GUIDES_DOOR = 21;
/** Gift 14: 75% off one marketing order per conference (marketing days). */
export const MARKETING_SALE_DOOR = 14;
/** Gift 12: Gavelling Ambassador applications (open until 16 Jan 2027 00:00 UTC; moved from door 15 on 11 Dec 2026). */
export const AMBASSADORS_DOOR = 12;
/** Gift 20: Gavelling Unlimited for life, one payment, on sale 20 Dec 2026 06:00 UTC to 1 Jan 2027 06:00 UTC. */
export const LIFETIME_DOOR = 20;
const LIFETIME_WINDOW: GiftWindow = { startsAt: '2026-12-20T06:00:00Z', endsAt: '2027-01-01T06:00:00Z' };
export const AMBASSADORS_CLOSES_FALLBACK = '2027-01-16T00:00:00Z';
/** Gift 17: Peter's WhatsApp stickers (src/lib/adventStickers.ts). */
export const STICKERS_DOOR = 17;
/** Gift 23: the one-word guessing game (src/lib/munWordle.ts). Gift 24: Merry Crisis, the Gavelling Crisis launch. */
export const MUN_WORDLE_DOOR = 23;
export const CRISIS_DOOR = 24;

function parseGiftCredit(raw: unknown): GiftCreditDoor {
  const o = (raw ?? {}) as Record<string, unknown>;
  const st = o.gift_state === 'sent' || o.gift_state === 'expired' ? o.gift_state : 'ready';
  return {
    giftId: typeof o.gift_id === 'string' ? o.gift_id : null,
    state: st,
    to: typeof o.gift_to === 'string' && o.gift_to.trim() ? o.gift_to : null,
    expiresAt: typeof o.expires_at === 'string' ? o.expires_at : '2026-12-25T00:00:00Z',
  };
}

function parseWindow(raw: unknown, fallback: GiftWindow): GiftWindow {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    startsAt: typeof o.starts_at === 'string' ? o.starts_at : fallback.startsAt,
    endsAt: typeof o.ends_at === 'string' ? o.ends_at : fallback.endsAt,
  };
}

/** Tells the credit prices (prompt 34) to re-read this person's discount. Keep the event name. */
export function announceCreditDiscountChanged(): void {
  try { window.dispatchEvent(new Event('gv-credit-discount-changed')); } catch { /* no window */ }
}

function parseWheel(raw: unknown, allowed: readonly number[] = WHEEL_PCTS): DiscountWheelDoor {
  const o = (raw ?? {}) as Record<string, unknown>;
  const pct = typeof o.pct === 'number' && allowed.includes(o.pct) ? o.pct : null;
  return { pct, endsAt: typeof o.ends_at === 'string' ? o.ends_at : null };
}

const COMPETITIVE_FALLBACK: CompetitiveDoor = { game: 8, seconds: 20, playUrl: '/munillion', prizes: [] };

/** The prizes (owner, 4 Dec 2026), for the preview only; the real ones come from advent_special_doors. */
const COMPETITIVE_PREVIEW_PRIZES: CompetitiveDoor['prizes'] = [
  { places: '1st', prize: 'A $30 conference voucher' },
  { places: '2nd', prize: '1 year of Gavelling Unlimited' },
  { places: '3rd', prize: '6 months of Gavelling Unlimited' },
  { places: '4th to 10th', prize: '3 months of Gavelling Unlimited' },
];

function parseCompetitive(raw: unknown): CompetitiveDoor {
  const s = (raw ?? null) as Record<string, unknown> | null;
  if (!s || typeof s !== 'object') return { ...COMPETITIVE_FALLBACK };
  const prizes = Array.isArray(s.prizes)
    ? (s.prizes as unknown[]).flatMap((x) => {
      const r = (x ?? null) as Record<string, unknown> | null;
      return r && typeof r.places === 'string' && typeof r.prize === 'string' ? [{ places: r.places, prize: r.prize }] : [];
    })
    : [];
  return {
    game: typeof s.game === 'number' ? s.game : COMPETITIVE_FALLBACK.game,
    seconds: typeof s.seconds === 'number' && s.seconds > 0 ? s.seconds : COMPETITIVE_FALLBACK.seconds,
    playUrl: typeof s.play_url === 'string' && s.play_url.startsWith('/') ? s.play_url : COMPETITIVE_FALLBACK.playUrl,
    prizes,
  };
}

export interface PrizeInfo {
  key: AdventSymbol;
  name: string;
  /** How rare it is, in plain words. */
  rarity: string;
  /** What the winner can do with it, in the "You won" pop-up. */
  won: string;
  /** Sent by the team by hand under the advent terms (/terms/advent-calendar). */
  byHand: boolean;
}

/** Where the advent calendar's terms live (src/app/terms/advent-calendar/page.tsx). */
export const ADVENT_TERMS_PATH = '/terms/advent-calendar';

/** Most common first, the order the "What You Can Win" list shows them. The "1 free MUN"
 *  prize became the two conference vouchers (owner, 1 Dec 2026). */
export const PRIZES: PrizeInfo[] = [
  { key: 'credit_1', name: '1 credit', rarity: 'Most common', byHand: false,
    won: 'It is already on your account. Use it to apply to a conference on Gavelling or to unlock a premium guide.' },
  { key: 'credits_3', name: '3 credits', rarity: 'Common', byHand: false,
    won: 'They are already on your account. Use them to apply to conferences, unlock premium guides, or spend them in the Store.' },
  { key: 'unlimited_month', name: '1 month of Unlimited', rarity: 'Rare', byHand: false,
    won: 'Your month has started: every premium guide, Job Board alerts and insights, and your job applications seen first. It ends by itself, no card needed.' },
  { key: 'voucher_10', name: '$10 conference voucher', rarity: 'Very rare', byHand: true,
    won: 'USD 10 off the delegate fee of any conference hosted on Gavelling, anywhere in the world. To claim it, email info@gavelling.com within 30 days.' },
  { key: 'voucher_50', name: '$50 conference voucher', rarity: 'Ultra rare', byHand: true,
    won: 'USD 50 off the delegate fee of any conference hosted on Gavelling, anywhere in the world. To claim it, email info@gavelling.com within 30 days.' },
  { key: 'gavel', name: 'A custom gavel', rarity: 'Ultra rare', byHand: true,
    won: 'A real gavel with your name on it. Type the name below and we will email you to send it.' },
  { key: 'free_mun_year', name: 'Free MUNs for a year', rarity: 'Only one', byHand: true,
    won: 'Your delegate fees at conferences hosted on Gavelling, anywhere in the world, for a year. We will email you today.' },
];

export function prizeInfo(key: AdventSymbol): PrizeInfo {
  return PRIZES.find((p) => p.key === key) ?? PRIZES[0];
}

/** Prizes the team sends by hand. On these doors they show on the card but cannot be won
 *  (owner, 1 Dec 2026: none on door 1; 2 Dec 2026: none on door 2 either, advent_prize_caps).
 *  The database decides; this mirrors it for the preview. */
const PHYSICAL: AdventPrize[] = ['voucher_10', 'voucher_50', 'gavel', 'free_mun_year'];
const NO_PHYSICAL_DAYS = [1, 2];

const SYMBOLS: AdventSymbol[] = ['credit_1', 'credits_3', 'unlimited_month', 'voucher_10', 'voucher_50', 'gavel', 'free_mun_year'];

function isSymbol(v: unknown): v is AdventSymbol {
  return typeof v === 'string' && (SYMBOLS as string[]).includes(v);
}

function parseDraw(raw: unknown): AdventDraw | null {
  const a = (raw ?? null) as Record<string, unknown> | null;
  if (!a || typeof a.day !== 'number' || typeof a.prize !== 'string') return null;
  const KINDS: AdventDoorKind[] = ['munillion_competitive', 'wallpapers', 'discount_wheel', 'gift_credit', 'sponsored_day', 'free_guides', 'marketing_sale', 'ambassadors', 'worldmun_wheel', 'unlimited_lifetime', 'stickers', 'mun_wordle', 'crisis_launch'];
  const kind: AdventDoorKind = KINDS.includes(a.kind as AdventDoorKind) ? (a.kind as AdventDoorKind) : 'scratch';
  const prize = (a.prize === 'none' || isSymbol(a.prize)) ? (a.prize as AdventPrize) : 'none';
  const gavelName = typeof a.gavel_name === 'string' ? a.gavel_name : null;
  // A special door's row is never rejected for its cells; only a scratch card needs six.
  if (kind === 'munillion_competitive') {
    return { day: a.day, prize: 'none', cells: Array.isArray(a.cells) ? a.cells.filter(isSymbol) : [], gavelName, kind, special: parseCompetitive(a.special) };
  }
  if (kind === 'worldmun_wheel') {
    return { day: a.day, prize: 'none', cells: [], gavelName, kind, special: null, wheel: parseWheel(a.special, WORLDMUN_WHEEL_PCTS) };
  }
  if (kind === 'discount_wheel') {
    return { day: a.day, prize: 'none', cells: Array.isArray(a.cells) ? a.cells.filter(isSymbol) : [], gavelName, kind, special: null, wheel: parseWheel(a.special) };
  }
  if (kind === 'gift_credit') {
    return { day: a.day, prize: 'none', cells: [], gavelName, kind, special: null, giftCredit: parseGiftCredit(a.special) };
  }
  if (kind === 'sponsored_day') {
    return { day: a.day, prize: 'none', cells: [], gavelName, kind, special: null, window: parseWindow(a.special, { startsAt: '2026-12-10T06:00:00Z', endsAt: '2026-12-11T06:00:00Z' }) };
  }
  if (kind === 'ambassadors') {
    const o = (a.special ?? {}) as Record<string, unknown>;
    return { day: a.day, prize: 'none', cells: [], gavelName, kind, special: null, closesAt: typeof o.closes_at === 'string' ? o.closes_at : AMBASSADORS_CLOSES_FALLBACK };
  }
  if (kind === 'marketing_sale') {
    return { day: a.day, prize: 'none', cells: [], gavelName, kind, special: null, window: parseWindow(a.special, { startsAt: '2026-12-14T06:00:00Z', endsAt: '2026-12-25T06:00:00Z' }) };
  }
  if (kind === 'unlimited_lifetime') {
    return { day: a.day, prize: 'none', cells: [], gavelName, kind, special: null, window: parseWindow(a.special, LIFETIME_WINDOW) };
  }
  if (kind === 'free_guides') {
    return { day: a.day, prize: 'none', cells: [], gavelName, kind, special: null, window: parseWindow(a.special, { startsAt: '2026-12-21T06:00:00Z', endsAt: '2026-12-22T06:00:00Z' }) };
  }
  if (kind === 'wallpapers' || kind === 'stickers' || kind === 'mun_wordle' || kind === 'crisis_launch') {
    return { day: a.day, prize: 'none', cells: Array.isArray(a.cells) ? a.cells.filter(isSymbol) : [], gavelName, kind, special: null };
  }
  if (!Array.isArray(a.cells)) return null;
  const cells = a.cells.filter(isSymbol);
  if (cells.length !== 6) return null;
  return { day: a.day, prize, cells, gavelName, kind, special: null };
}

/** The squares that make the win: the three of the prize's symbol (none on a losing card). */
export function winningCells(draw: AdventDraw): number[] {
  if (draw.prize === 'none') return [];
  return draw.cells.map((c, i) => (c === draw.prize ? i : -1)).filter((i) => i >= 0);
}

// ── Today ─────────────────────────────────────────────────────────────────────

/** Today's door on this device's calendar: 1 to 24 in its day, 24 from 25 to 31 December (the calendar stays
 *  open with no new gift), null before 1 December and from 06:00 UTC on 1 January 2027. */
export function todayDoor(now = new Date()): number | null {
  // Doors unlock at 06:00 UTC with the day's MUNillion; the database twin is _munillion_game_day().
  const game = new Date(now.getTime() - ADVENT_SWITCH_HOUR_UTC * 3_600_000);
  if (game.getUTCFullYear() !== ADVENT_YEAR || game.getUTCMonth() !== 11) return null;
  const d = game.getUTCDate();
  if (d < 1) return null;
  return Math.min(d, ADVENT_DAYS);
}

/** Every gift is out: true from 06:00 UTC on 25 December (the calendar stays open to 31 December). */
export function adventIsOver(now = new Date()): boolean {
  return now.getTime() >= Date.UTC(ADVENT_YEAR, 11, ADVENT_DAYS + 1, ADVENT_SWITCH_HOUR_UTC);
}

/** Milliseconds until the next door unlocks (the next 06:00 UTC); MunillionGame's msToNextGame, kept apart. */
export function msToNextDoor(now: number): number {
  const d = new Date(now);
  let next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), ADVENT_SWITCH_HOUR_UTC);
  if (next <= now) next += 24 * 3600 * 1000;
  return Math.max(0, next - now);
}

/** HH:MM:SS. */
export function formatCountdown(ms: number): string {
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

export function doorDateLabel(day: number): string {
  return `${day} December`;
}

// ── Shown once a day per browser and account ──────────────────────────────────

const shownKey = (uid: string, day: number) => `gv-advent-shown-${ADVENT_YEAR}-${day}:${uid}`;

export function wasShownToday(uid: string, day: number): boolean {
  try { return window.localStorage.getItem(shownKey(uid, day)) === '1'; } catch { return false; }
}

export function markShownToday(uid: string, day: number): void {
  try { window.localStorage.setItem(shownKey(uid, day), '1'); } catch { /* once per page visit then */ }
}

// ── The database ──────────────────────────────────────────────────────────────

/** Every door this account opened. null = the read failed (or the SQL is not applied yet). */
export async function fetchMyAdventDays(): Promise<AdventDraw[] | null> {
  try {
    const client = await getFreshAuthedClient();
    if (!client) return null;
    const res = await client.rpc('advent_my_days');
    if (res.error || !Array.isArray(res.data)) return null;
    return (res.data as unknown[]).map(parseDraw).filter((d): d is AdventDraw => !!d);
  } catch {
    return null;
  }
}

export type OpenResult =
  | { ok: true; draw: AdventDraw; already: boolean }
  | { ok: false; message: string };

const OPEN_MESSAGES: Record<string, string> = {
  signin: 'Sign in to open your door.',
  not_yet: 'This door is not ready yet. Come back on its day.',
  missed: 'This door has closed.',
  bad_day: 'This door does not exist.',
  closed: 'The advent calendar has closed.',
};

export async function openAdventDoor(day: number): Promise<OpenResult> {
  const fail = 'Could not open the door. Try again.';
  try {
    const client = await getFreshAuthedClient();
    if (!client) return { ok: false, message: OPEN_MESSAGES.signin };
    const res = await client.rpc('advent_open_day', { p_day: day });
    const r = res.data as Record<string, unknown> | null;
    if (res.error || !r) return { ok: false, message: fail };
    if (r.ok !== true) return { ok: false, message: OPEN_MESSAGES[String(r.reason)] ?? fail };
    const draw = parseDraw(r);
    if (!draw) return { ok: false, message: fail };
    return { ok: true, draw, already: r.already === true };
  } catch {
    return { ok: false, message: fail };
  }
}

export async function saveGavelName(day: number, name: string): Promise<boolean> {
  try {
    const client = await getFreshAuthedClient();
    if (!client) return false;
    const res = await client.rpc('advent_set_gavel_name', { p_day: day, p_name: name.trim() });
    return !res.error && (res.data as { ok?: boolean } | null)?.ok === true;
  } catch {
    return false;
  }
}

// ── The preview (no database, grants nothing) ─────────────────────────────────

function shuffle<T>(xs: T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Losing cards tease the big prizes (owner, 1 Dec 2026): the two pairs are picked by weight, so
 *  two free MUNs for a year or two gavels show up often and the third never does. Mirrors
 *  _advent_cells in scratch-advent-calendar.sql (weighted order without replacement). */
const NEAR_MISS_WEIGHT: Record<AdventSymbol, number> = {
  free_mun_year: 6, gavel: 5, voucher_50: 3, voucher_10: 1.5, unlimited_month: 1.5, credits_3: 1, credit_1: 1,
};
function nearMissOrder(): AdventSymbol[] {
  return SYMBOLS
    .map((s) => ({ s, k: Math.pow(Math.random(), 1 / NEAR_MISS_WEIGHT[s]) }))
    .sort((x, y) => y.k - x.k)
    .map((x) => x.s);
}

/** The same card the database builds: four different symbols, three of a kind only on a win.
 *  `force` picks the prize ('none' for a losing card); otherwise it draws at the real odds. */
export function previewDraw(day: number, force?: AdventPrize): AdventDraw {
  let prize: AdventPrize;
  if (force) prize = force;
  else {
    const r = Math.random();
    prize = r < 0.0002 ? 'free_mun_year' : r < 0.001 ? 'gavel' : r < 0.002 ? 'voucher_50' : r < 0.006 ? 'voucher_10'
      : r < 0.022 ? 'unlimited_month' : r < 0.062 ? 'credits_3' : r < 0.2 ? 'credit_1' : 'none';
    if (NO_PHYSICAL_DAYS.includes(day) && PHYSICAL.includes(prize)) prize = 'none';
  }
  let cells: AdventSymbol[];
  if (prize === 'none') {
    const p = nearMissOrder();
    cells = [p[0], p[0], p[1], p[1], p[2], p[3]];
  } else {
    const p = shuffle(SYMBOLS.filter((s) => s !== prize));
    cells = [prize, prize, prize, p[0], p[1], p[2]];
  }
  return { day, prize, cells: shuffle(cells), gavelName: null, kind: 'scratch', special: null, preview: true };
}

/** `?advent_preview=competitive`: the door 4 or door 16 card with the fallback data (game 8, or 20 for door 16), nothing written. */
export function competitivePreviewDraw(day: 4 | 16 = 4): AdventDraw {
  return {
    day, prize: 'none', cells: [], gavelName: null, kind: 'munillion_competitive',
    special: { ...COMPETITIVE_FALLBACK, ...(day === 16 ? { game: 20 } : {}), prizes: COMPETITIVE_PREVIEW_PRIZES }, preview: true,
  };
}

export type AdventPreview = {
  on: boolean; force?: AdventPrize; competitive?: boolean; wallpapers?: boolean; wheel?: number;
  /** Gift 15: the WorldMUN wheel's pct. */
  worldmun?: number;
  /** Gift 8: ready, sent to "Maya", or sent to an email with no account. */
  gift8?: 'ready' | 'sent' | 'email';
  sponsored?: boolean;
  guides?: boolean;
  marketing?: boolean;
  ambassadors?: boolean;
  /** Gift 17: the WhatsApp stickers. */
  stickers?: boolean;
  /** Gift 23: the word game. */
  wordle?: boolean;
  /** Gift 24: Merry Crisis. */
  crisis?: boolean;
  /** Gift 20: Unlimited for life. */
  lifetime?: boolean;
};

/** `?advent_preview=gift8` / `gift8sent` / `gift8email`: the gift 8 card, nothing written. */
export function giftCreditPreviewDraw(mode: 'ready' | 'sent' | 'email'): AdventDraw {
  return {
    day: 8, prize: 'none', cells: [], gavelName: null, kind: 'gift_credit', special: null, preview: true,
    giftCredit: { giftId: null, state: mode === 'ready' ? 'ready' : 'sent', to: mode === 'sent' ? 'Maya' : null, expiresAt: '2026-12-25T00:00:00Z' },
  };
}

/** `?advent_preview=sponsored` / `guides`: gift 10 or 21 with its day counting down from now, nothing written. */
export function windowPreviewDraw(day: 10 | 21): AdventDraw {
  const now = Date.now();
  const left = day === 10 ? (17 * 60 + 42) * 60_000 : (21 * 60 + 3) * 60_000;
  return {
    day, prize: 'none', cells: [], gavelName: null, kind: day === 10 ? 'sponsored_day' : 'free_guides', special: null, preview: true,
    window: { startsAt: new Date(now + left - 86_400_000).toISOString(), endsAt: new Date(now + left).toISOString() },
  };
}

/** `?advent_preview=stickers`: the gift 17 card, nothing written. */
export function stickersPreviewDraw(): AdventDraw {
  return { day: STICKERS_DOOR, prize: 'none', cells: [], gavelName: null, kind: 'stickers', special: null, preview: true };
}

/** `?advent_preview=wordle`: the gift 23 card, no guess read or written. */
export function munWordlePreviewDraw(): AdventDraw {
  return { day: MUN_WORDLE_DOOR, prize: 'none', cells: [], gavelName: null, kind: 'mun_wordle', special: null, preview: true };
}

/** `?advent_preview=crisis`: the gift 24 card, nothing written. */
export function crisisLaunchPreviewDraw(): AdventDraw {
  return { day: CRISIS_DOOR, prize: 'none', cells: [], gavelName: null, kind: 'crisis_launch', special: null, preview: true };
}

/** `?advent_preview=ambassadors`: the gift 12 card, nothing written. */
export function ambassadorsPreviewDraw(): AdventDraw {
  return { day: AMBASSADORS_DOOR, prize: 'none', cells: [], gavelName: null, kind: 'ambassadors', special: null, preview: true, closesAt: AMBASSADORS_CLOSES_FALLBACK };
}

/** `?advent_preview=marketing`: gift 14 with its real window (ends 06:00 UTC 25 Dec), nothing written. */
export function marketingSalePreviewDraw(): AdventDraw {
  return {
    day: 14, prize: 'none', cells: [], gavelName: null, kind: 'marketing_sale', special: null, preview: true,
    window: { startsAt: '2026-12-14T06:00:00Z', endsAt: '2026-12-25T06:00:00Z' },
  };
}

/** `?advent_preview=lifetime`: gift 20 with its real window (ends 06:00 UTC 1 Jan 2027), nothing written. */
export function lifetimePreviewDraw(): AdventDraw {
  return {
    day: LIFETIME_DOOR, prize: 'none', cells: [], gavelName: null, kind: 'unlimited_lifetime', special: null, preview: true,
    window: { ...LIFETIME_WINDOW },
  };
}

/** `?advent_preview=wheel` (30%) / `wheel80`: the door 6 card, nothing written. */
export function discountWheelPreviewDraw(pct: number): AdventDraw {
  return {
    day: 6, prize: 'none', cells: [], gavelName: null, kind: 'discount_wheel', special: null,
    wheel: { pct, endsAt: '2026-12-24T23:59:59Z' }, preview: true,
  };
}

/** `?advent_preview=worldmun`: the gift 15 card landing on 30%, nothing written. */
export function worldmunWheelPreviewDraw(pct: number): AdventDraw {
  return {
    day: WORLDMUN_WHEEL_DOOR, prize: 'none', cells: [], gavelName: null, kind: 'worldmun_wheel', special: null,
    wheel: { pct, endsAt: '2026-12-24T23:59:59Z' }, preview: true,
  };
}

/** `?advent_preview=wallpapers`: the door 5 wallpapers card, nothing written. */
export function wallpapersPreviewDraw(): AdventDraw {
  return { day: 5, prize: 'none', cells: [], gavelName: null, kind: 'wallpapers', special: null, preview: true };
}

/** `?advent_preview=1` (a made-up draw at the real odds), `?advent_preview=<prize>` / `none`,
 *  `?advent_preview=competitive` (every pressed door opens the door 4 card; doors 4 and 16 are both competitive) or
 *  `?advent_preview=wallpapers` (door 5 opens before its day, opened or not), or
 *  `?advent_preview=wheel` / `wheel80` (door 6 the same way, landing on 30% / 80%), or
 *  `?advent_preview=worldmun` (gift 15, the Harvard WorldMUN wheel landing on 30%), or
 *  `?advent_preview=gift8` / `gift8sent` / `gift8email` / `sponsored` / `guides` (gifts 8, 10 and 21), or
 *  `?advent_preview=lifetime` (gift 20, Unlimited for life), or
 *  `?advent_preview=stickers` (gift 17, the WhatsApp stickers), or
 *  `?advent_preview=wordle` / `crisis` (gift 23, the word game, and gift 24, Merry Crisis). */
export function readAdventPreview(): AdventPreview {
  if (typeof window === 'undefined') return { on: false };
  // Trimmed first: Chrome autocompletes a trailing space, which made every preview silently fail.
  const v = new URLSearchParams(window.location.search).get('advent_preview')?.trim();
  if (!v) return { on: false };
  if (v === 'gift8') return { on: true, gift8: 'ready' };
  if (v === 'gift8sent') return { on: true, gift8: 'sent' };
  if (v === 'gift8email') return { on: true, gift8: 'email' };
  if (v === 'sponsored') return { on: true, sponsored: true };
  if (v === 'guides') return { on: true, guides: true };
  if (v === 'marketing') return { on: true, marketing: true };
  if (v === 'lifetime') return { on: true, lifetime: true };
  if (v === 'ambassadors') return { on: true, ambassadors: true };
  if (v === 'stickers') return { on: true, stickers: true };
  if (v === 'wordle') return { on: true, wordle: true };
  if (v === 'crisis') return { on: true, crisis: true };
  if (v === 'competitive') return { on: true, competitive: true };
  if (v === 'wallpapers') return { on: true, wallpapers: true };
  if (v === 'wheel') return { on: true, wheel: 30 };
  if (v === 'wheel80') return { on: true, wheel: 80 };
  if (v === 'worldmun') return { on: true, worldmun: 30 };
  if (v === 'none' || isSymbol(v)) return { on: true, force: v as AdventPrize };
  return { on: true };
}

// ── Opened on request (the gift button beside the credits in the top bar) ─────

const OPEN_EVENT = 'gv-advent-open';

/** Opens the calendar now (AdventGate listens), whatever the once-a-day pop-up already did. */
export function openAdventCalendar(): void {
  try { window.dispatchEvent(new Event(OPEN_EVENT)); } catch { /* no window */ }
}

export function onAdventOpenRequest(fn: () => void): () => void {
  window.addEventListener(OPEN_EVENT, fn);
  return () => window.removeEventListener(OPEN_EVENT, fn);
}
