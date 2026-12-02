'use client';

// ── Gifts: credits or Unlimited days sent to ONE person (prompt 14, 2 Dec 2026) ──
//
// The one client library for gifts. Table public.gifts is never read directly:
// every read and write is an RPC (authenticated only, each answers jsonb), and
// the database sends the recipient's email itself. An unopened gift goes back to
// the sender after 60 days (credits to the balance, Unlimited as a 'ready' gift).
//
//   gift_find_recipient   up to 6 accounts (exact email, or a name prefix), never the caller
//   send_gift             balance / card / a gift the caller already owns (p_gift)
//   cancel_unpaid_gift    the sender drops a card gift they never paid for
//   my_received_gifts     Manage account (platform gifts open with activateMyGift, src/lib/gifts.ts)
//   my_sent_gifts         the sender's list
//   my_incoming_gift      the newest unseen gift for me (GiftArrivalGate)
//   mark_gift_seen        saved for later
//   open_gift             adds it; only the person it is for
//
// Card payment: edge function create-gift-checkout {giftId, embedded?, returnTo},
// returning to returnTo with ?gift=sent&session_id=... (GiftHost handles it).
//
// The pop-up is one global store like src/lib/purchasePopup.ts: any button calls
// openGiftPopup(), the one <GiftHost /> in the root layout renders it.

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { UserFacingError, friendlyError, plainOrFallback } from '@/lib/friendlyError';
import { extractFunctionErrorMessage } from '@/lib/payments';
import { CHRISTMAS_SALE_KEY, useRunningSale } from '@/lib/storeSale';

export type GiftKind = 'credits' | 'unlimited_days';

export interface GiftRecipientMatch { id: string; name: string; avatar_url: string | null }

export interface ReceivedGift {
  id: string;
  kind: GiftKind;
  amount: number;
  title: string | null;
  message: string | null;
  color: string;
  sender_name: string;
  /** null for Gavelling. */
  sender_id: string | null;
  /** Only while available. */
  code: string | null;
  sent_at: string | null;
  claimed_at: string | null;
  seen_at: string | null;
  open_by: string | null;
  state: 'available' | 'used';
  origin: 'gift' | 'platform';
}

export interface ReceivedGifts { available: number; used: number; sent: number; gifts: ReceivedGift[] }

export interface SentGift {
  id: string;
  kind: GiftKind;
  amount: number;
  title: string | null;
  message: string | null;
  color: string;
  to: string;
  source: 'balance' | 'card' | 'year_gift' | 'returned';
  state: 'ready' | 'scheduled' | 'not_opened' | 'opened' | 'came_back';
  created_at: string;
  send_at: string | null;
  sent_at: string | null;
  claimed_at: string | null;
  returned_at: string | null;
  returns_on: string | null;
  paid_cents: number | null;
}

export interface IncomingGift {
  id: string;
  kind: GiftKind;
  amount: number;
  title: string | null;
  message: string | null;
  color: string;
  sender_name: string;
  code: string | null;
  sent_at: string | null;
}

export interface SendGiftInput {
  kind: GiftKind;
  amount: number;
  title: string;
  message: string;
  color: string;
  recipientUser?: string | null;
  recipientEmail?: string | null;
  recipientName?: string | null;
  pay: 'balance' | 'card';
  sendAt?: string | null;
  /** A gift the person already owns (the year to give, or one that came back): sent with no payment. */
  giftId?: string | null;
}

export type SendGiftResult =
  | { ok: true; giftId: string; status: 'sent' | 'scheduled' | 'awaiting_payment'; priceCents: number | null }
  | { ok: false; needCredits: true; message: string };

/** How long an unopened gift waits before it goes back to the sender. */
export const GIFT_RETURN_DAYS = 60;

const SESSION_EXPIRED = 'Your session has expired. Refresh the page and sign in again.';

async function client() {
  const c = await getFreshAuthedClient();
  if (!c) throw new UserFacingError(SESSION_EXPIRED);
  return c;
}

type Row = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const kindOf = (v: unknown): GiftKind => (v === 'unlimited_days' ? 'unlimited_days' : 'credits');

/** Runs one RPC; a database or network failure becomes the fallback sentence. */
async function rpc(fn: string, args: Row | undefined, fallback: string): Promise<unknown> {
  try {
    const c = await client();
    const { data, error } = args ? await c.rpc(fn, args) : await c.rpc(fn);
    if (error) throw new UserFacingError(friendlyError(error, fallback));
    return data;
  } catch (e) {
    throw new UserFacingError(friendlyError(e, fallback));
  }
}

/** An {ok:false, message} answer becomes the database's own sentence. */
function okOrThrow(data: unknown, fallback: string): Row {
  const a = (data ?? null) as Row | null;
  if (!a || a.ok !== true) throw new UserFacingError(plainOrFallback(str(a?.message), fallback));
  return a;
}

export async function findGiftRecipient(q: string): Promise<GiftRecipientMatch[]> {
  const t = q.trim();
  if (t.length < 3) return [];
  const data = await rpc('gift_find_recipient', { p_q: t }, 'Could not search for people. Try again.');
  if (!Array.isArray(data)) return [];
  return (data as Row[])
    .filter((r) => typeof r?.id === 'string')
    .map((r) => ({ id: r.id as string, name: str(r.name) ?? '', avatar_url: str(r.avatar_url) }));
}

export async function sendGift(input: SendGiftInput): Promise<SendGiftResult> {
  const fallback = 'Your gift could not be sent. Try again in a moment.';
  const data = await rpc('send_gift', {
    p_kind: input.kind,
    p_amount: input.amount,
    p_title: input.title.trim(),
    p_message: input.message.trim(),
    p_color: input.color,
    p_recipient_user: input.recipientUser ?? null,
    p_recipient_email: input.recipientEmail ? input.recipientEmail.trim() : null,
    p_recipient_name: input.recipientName ?? null,
    p_pay: input.pay,
    p_send_at: input.sendAt ?? null,
    p_gift: input.giftId ?? null,
  }, fallback);
  const a = (data ?? null) as Row | null;
  if (a && a.ok !== true && a.need_credits === true) {
    return { ok: false, needCredits: true, message: str(a.message) || 'You do not have enough credits for this gift' };
  }
  const r = okOrThrow(a, fallback);
  const status = r.status === 'scheduled' || r.status === 'awaiting_payment' ? r.status : 'sent';
  return { ok: true, giftId: String(r.gift_id ?? ''), status, priceCents: num(r.price_cents) };
}

export async function cancelUnpaidGift(giftId: string): Promise<void> {
  const data = await rpc('cancel_unpaid_gift', { p_gift: giftId }, 'Could not cancel this gift.');
  okOrThrow(data, 'Could not cancel this gift.');
}

export async function fetchReceivedGifts(): Promise<ReceivedGifts> {
  const data = await rpc('my_received_gifts', undefined, 'Could not load your gifts. Try again.');
  const a = (data ?? {}) as Row;
  const gifts = Array.isArray(a.gifts) ? (a.gifts as Row[]) : [];
  return {
    available: num(a.available) ?? 0,
    used: num(a.used) ?? 0,
    sent: num(a.sent) ?? 0,
    gifts: gifts.filter((g) => typeof g?.id === 'string').map((g) => ({
      id: g.id as string,
      kind: kindOf(g.kind),
      amount: num(g.amount) ?? 0,
      title: str(g.title),
      message: str(g.message),
      color: str(g.color) ?? '#1B3828',
      sender_name: str(g.sender_name) ?? 'Gavelling',
      sender_id: str(g.sender_id),
      code: str(g.code),
      sent_at: str(g.sent_at),
      claimed_at: str(g.claimed_at),
      seen_at: str(g.seen_at),
      open_by: str(g.open_by),
      state: g.state === 'used' ? 'used' : 'available',
      origin: g.origin === 'platform' ? 'platform' : 'gift',
    })),
  };
}

// ── my_received_gifts, shared (prompt 16) ───────────────────────────────────
// One read per account per page load, shared by the account rail's Gifts count,
// the Plan and Credits gift banner and Gifts and Codes. reloadReceivedGifts()
// re-reads after a redeem, an activation or a gift sent. A failed read keeps
// what was there (null on the first read).

let rgUid: string | null = null;
let rg: ReceivedGifts | null = null;
let rgSeq = 0;
const rgListeners = new Set<() => void>();

function rgEmit() { rgListeners.forEach((l) => l()); }

export function reloadReceivedGifts(): void {
  const uid = rgUid;
  if (!uid) return;
  const seq = ++rgSeq;
  void fetchReceivedGifts().then(
    (d) => { if (rgUid === uid && seq === rgSeq) { rg = d; rgEmit(); } },
    () => { /* keep what was there */ },
  );
}

function rgSubscribe(l: () => void) {
  rgListeners.add(l);
  return () => { rgListeners.delete(l); };
}

/** The signed-in account's received gifts (null until the first read answers). */
export function useReceivedGifts(uid: string | null): ReceivedGifts | null {
  const snap = useSyncExternalStore(rgSubscribe, () => rg, () => null);
  useEffect(() => {
    if (uid === rgUid) return;
    rgUid = uid;
    rg = null;
    rgEmit();
    if (uid) reloadReceivedGifts();
  }, [uid]);
  return uid && uid === rgUid ? snap : null;
}

const SENT_STATES: SentGift['state'][] = ['ready', 'scheduled', 'not_opened', 'opened', 'came_back'];
const SENT_SOURCES: SentGift['source'][] = ['balance', 'card', 'year_gift', 'returned'];

export async function fetchSentGifts(): Promise<SentGift[]> {
  const data = await rpc('my_sent_gifts', undefined, 'Could not load the gifts you sent. Try again.');
  if (!Array.isArray(data)) return [];
  return (data as Row[]).filter((g) => typeof g?.id === 'string').map((g) => ({
    id: g.id as string,
    kind: kindOf(g.kind),
    amount: num(g.amount) ?? 0,
    title: str(g.title),
    message: str(g.message),
    color: str(g.color) ?? '#1B3828',
    to: str(g.to) ?? '',
    source: SENT_SOURCES.includes(g.source as SentGift['source']) ? (g.source as SentGift['source']) : 'balance',
    state: SENT_STATES.includes(g.state as SentGift['state']) ? (g.state as SentGift['state']) : 'not_opened',
    created_at: str(g.created_at) ?? '',
    send_at: str(g.send_at),
    sent_at: str(g.sent_at),
    claimed_at: str(g.claimed_at),
    returned_at: str(g.returned_at),
    returns_on: str(g.returns_on),
    paid_cents: num(g.paid_cents),
  }));
}

export function parseIncomingGift(raw: unknown): IncomingGift | null {
  const g = (raw ?? null) as Row | null;
  if (!g || typeof g.id !== 'string') return null;
  return {
    id: g.id,
    kind: kindOf(g.kind),
    amount: num(g.amount) ?? 0,
    title: str(g.title),
    message: str(g.message),
    color: str(g.color) ?? '#1B3828',
    sender_name: str(g.sender_name) ?? 'Gavelling',
    code: str(g.code),
    sent_at: str(g.sent_at),
  };
}

export async function fetchIncomingGift(): Promise<IncomingGift | null> {
  const data = await rpc('my_incoming_gift', undefined, 'Could not check for gifts.');
  return parseIncomingGift(data);
}

export async function markGiftSeen(giftId: string): Promise<void> {
  await rpc('mark_gift_seen', { p_gift: giftId }, 'Could not save your gift. Try again.');
}

/** Adds the gift to the caller's account; answers the database's sentence. */
export async function openGift(giftId: string): Promise<string> {
  const fallback = 'Could not add your gift. Try again.';
  const a = okOrThrow(await rpc('open_gift', { p_gift: giftId }, fallback), fallback);
  return str(a.message) || 'Added to your account';
}

// ── Card checkout (create-gift-checkout) ───────────────────────────────────

const CHECKOUT_FALLBACK = 'Could not start the payment. Please try again.';

export type GiftCheckout = { kind: 'embedded'; clientSecret: string } | { kind: 'hosted'; url: string };

function returnToHere(): string {
  if (typeof window === 'undefined') return '/';
  return window.location.pathname + window.location.search;
}

/** The same shape as startCreditsCheckout: the token is read at call time, never held in state. */
export async function startGiftCheckout(giftId: string, embedded: boolean): Promise<GiftCheckout> {
  const supabase = await getFreshAuthedClient();
  if (!supabase) throw new UserFacingError(SESSION_EXPIRED);
  const { data, error } = await supabase.functions.invoke('create-gift-checkout', {
    body: { giftId, returnTo: returnToHere(), ...(embedded ? { embedded: true } : {}) },
  });
  // Not deployed until the test pass: a 404 has no body sentence, so friendlyError's fallback shows.
  if (error) throw new UserFacingError(plainOrFallback(await extractFunctionErrorMessage(error), CHECKOUT_FALLBACK));
  const r = data as { ok?: boolean; error?: string; message?: string; url?: string; clientSecret?: string } | null;
  if (!r?.ok) throw new UserFacingError(plainOrFallback(r?.message || r?.error, CHECKOUT_FALLBACK));
  if (embedded && r.clientSecret) return { kind: 'embedded', clientSecret: r.clientSecret };
  if (r.url) return { kind: 'hosted', url: r.url };
  throw new UserFacingError(CHECKOUT_FALLBACK);
}

// ── The voucher's look ──────────────────────────────────────────────────────

export const VOUCHER_PRESETS: { name: string; hex: string }[] = [
  { name: 'Cranberry', hex: '#C21E2C' },
  { name: 'Pine', hex: '#1E5A3A' },
  { name: 'Gold', hex: '#E2B84E' },
  { name: 'Midnight', hex: '#2A3760' },
  { name: 'Ivory', hex: '#F3ECDD' },
  { name: 'Forest', hex: '#1B3828' },
];

export function isHexColor(v: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(v);
}

/** Text colour on a voucher. The database's _gift_ink: keep the two twins. */
export function inkFor(hex: string): '#1C1410' | '#FFF8EE' {
  if (!isHexColor(hex)) return '#FFF8EE';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#1C1410' : '#FFF8EE';
}

/** The big amount: credits are the number; Unlimited is "1 YEAR", "N MONTHS" or "N DAYS". */
export function voucherBig(kind: GiftKind, amount: number): string {
  if (kind === 'credits') return String(amount);
  if (amount === 365) return '1 YEAR';
  if (amount > 0 && amount % 30 === 0) {
    const n = amount / 30;
    return `${n} ${n === 1 ? 'MONTH' : 'MONTHS'}`;
  }
  return `${amount} ${amount === 1 ? 'DAY' : 'DAYS'}`;
}

export function voucherUnit(kind: GiftKind, amount: number): string {
  if (kind === 'unlimited_days') return 'GAVELLING UNLIMITED';
  return amount === 1 ? 'GAVELLING CREDIT' : 'GAVELLING CREDITS';
}

/** "10 credits", "a year of Unlimited", "2 months of Unlimited". */
export function giftLabel(kind: GiftKind, amount: number): string {
  if (kind === 'credits') return `${amount} ${amount === 1 ? 'credit' : 'credits'}`;
  if (amount === 365) return 'a year of Unlimited';
  if (amount > 0 && amount % 30 === 0) {
    const n = amount / 30;
    return n === 1 ? 'a month of Unlimited' : `${n} months of Unlimited`;
  }
  return `${amount} ${amount === 1 ? 'day' : 'days'} of Unlimited`;
}

// ── The pop-up store ───────────────────────────────────────────────────────

export interface GiftPopupRequest {
  kind?: GiftKind;
  amount?: number;
  /** A gift the person already owns (the year to give, or one that came back). */
  draftGiftId?: string;
  recipient?: { id: string; name: string; avatar_url?: string | null };
}

export type GiftPopupState =
  | { open: false; nonce: number }
  | { open: true; request: GiftPopupRequest; nonce: number };

let state: GiftPopupState = { open: false, nonce: 0 };
const listeners = new Set<() => void>();

function emit(next: GiftPopupState) {
  state = next;
  listeners.forEach((l) => l());
}

export function openGiftPopup(request: GiftPopupRequest = {}): void {
  emit({ open: true, request, nonce: state.nonce + 1 });
}

export function closeGiftPopup(): void {
  if (!state.open) return;
  emit({ open: false, nonce: state.nonce });
}

export function isGiftPopupOpen(): boolean {
  return state.open;
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

const SERVER_STATE: GiftPopupState = { open: false, nonce: 0 };

export function useGiftPopup(): GiftPopupState {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}

/** 'christmas' while the Christmas 2026 sale runs (or is previewed with ?sale_preview=christmas_2026). */
export function useGiftTheme(): 'christmas' | 'site' {
  const sale = useRunningSale();
  return sale?.key === CHRISTMAS_SALE_KEY ? 'christmas' : 'site';
}

/** Re-reads the received gifts (and runs `after`) when the gift pop-up closes: a gift was perhaps sent. */
export function useReloadOnGiftClose(after?: () => void) {
  const open = useGiftPopup().open;
  const was = useRef(open);
  useEffect(() => {
    if (was.current && !open) { reloadReceivedGifts(); after?.(); }
    was.current = open;
  }, [open, after]);
}
