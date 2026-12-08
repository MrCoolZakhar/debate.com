'use client';

// The marketing order (prompt 52, 8 Dec 2026; board https://claude.ai/artifact/YYjAiRDbPMCSicct4MCvBx, version A).
// One order per conference, paid ONCE with marketing_checkout (all or nothing; gift 14's 75% off covers the
// whole order, once per conference). Spotlights are booked by the checkout itself; email and Instagram packs
// become paid entitlements, set up in the flow (finishSetups sends them with their entitlement, free) or later
// in Your purchases. The order lives in sessionStorage per conference, so a reload keeps it.
// Every price comes from the catalogue or spotlightPrice / salePrice; "price" is shown, the server charges.

import { useCallback, useEffect, useState } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { UserFacingError, friendlyError } from '@/lib/friendlyError';
import { orderSocial, requestMarketingEmail, type EmailScope, type SocialPackage } from '@/lib/marketing';
import type { AnnouncementValues } from '@/app/manage/[slug]/communications/AnnouncementForm';
import type { StoreAnswer } from '@/app/manage/[slug]/store/storeApi';

export type OrderKind = 'email' | 'social' | 'spotlight' | 'bundle';
export interface OrderRange { from: string; to: string }

export type OrderPayload =
  | { kind: 'email'; scope: EmailScope; price: number }
  | { kind: 'social'; package: SocialPackage; price: number }
  | { kind: 'spotlight'; placement: string; ranges: OrderRange[]; description: string; hold: string | null; price: number }
  | { kind: 'bundle'; bundle: string; items: { placement: string; ranges: OrderRange[] }[]; description: string; holds: string[]; price: number };

export interface OrderSetup {
  email?: AnnouncementValues;
  social?: { message: string; images: string[] };
}

export interface OrderItem {
  key: string;
  kind: OrderKind;
  /** "World email", "Instagram Post", "Country Spotlight", "Launch bundle". */
  title: string;
  /** "Every MUNer on our list", "1 post on our Instagram", "Switzerland, 7 days". */
  line: string;
  full: number;
  price: number;
  payload: OrderPayload;
  setup: OrderSetup | null;
}

export interface OrderEntitlement {
  id: string;
  kind: 'email' | 'social';
  scope: string | null;
  package: string | null;
  source_kind: string | null;
  purchase_id: string | null;
}

export interface CheckoutAnswer extends StoreAnswer {
  basket?: string;
  item?: number;
  placement?: string;
  items?: { index: number; kind: string; purchase_id: string | null; entitlement_id: string | null; credits: number }[];
  entitlements?: OrderEntitlement[];
}

export type SetupResult = { key: string; state: 'booked' | 'sent' | 'later'; message?: string; /** The entitlement that waits to be set up. */ entitlementId?: string };

// ── Set-up drafts (prompt 53): what was typed for a paid piece, kept per entitlement until it is sent ───────

export interface SetupDraft {
  email?: AnnouncementValues;
  social?: { message: string; images: string[] };
}

const draftKey = (entitlementId: string) => `gv-setup-draft:${entitlementId}`;

export function loadSetupDraft(entitlementId: string): SetupDraft | null {
  try {
    const raw = window.localStorage.getItem(draftKey(entitlementId));
    if (!raw) return null;
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === 'object' ? (v as SetupDraft) : null;
  } catch { return null; }
}

export function saveSetupDraft(entitlementId: string, draft: SetupDraft): void {
  try { window.localStorage.setItem(draftKey(entitlementId), JSON.stringify(draft)); } catch { /* storage blocked: nothing kept */ }
}

export function clearSetupDraft(entitlementId: string): void {
  try { window.localStorage.removeItem(draftKey(entitlementId)); } catch { /* storage blocked */ }
}

export function newKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** A spotlight (or a bundle's spotlights) needs nothing more after the checkout. */
export function isBooked(it: OrderItem): boolean {
  return it.kind === 'spotlight';
}

/** Set up: a spotlight, or an email / Instagram item whose text is filled. A bundle counts when it has no
 *  email or Instagram part to write (its spotlights are chosen in the flow). */
export function isSetUp(it: OrderItem, bundleHasExtras: (kind: string) => boolean): boolean {
  if (it.kind === 'spotlight') return true;
  if (it.kind === 'bundle') return !bundleHasExtras((it.payload as { bundle: string }).bundle);
  return !!(it.kind === 'email' ? it.setup?.email : it.setup?.social);
}

/** marketing_checkout: the whole order, one transaction, paid once. */
export async function placeOrder(conferenceId: string, items: OrderItem[], topUp: boolean): Promise<CheckoutAnswer> {
  const fallback = 'Your order could not be placed. Nothing was charged. Try again in a moment.';
  try {
    const c = await getFreshAuthedClient();
    if (!c) throw new UserFacingError('Your session has expired. Refresh the page and sign in again.');
    const { data, error } = await c.rpc('marketing_checkout', { p_conf: conferenceId, p_items: items.map((i) => i.payload), p_top_up: topUp });
    if (error) throw new UserFacingError(friendlyError(error, fallback));
    return (data ?? {}) as CheckoutAnswer;
  } catch (e) {
    throw new UserFacingError(friendlyError(e, fallback));
  }
}

/** The item without its holds (after they were let go: the checkout then books the days if they are free). */
export function withoutHolds(it: OrderItem): OrderItem {
  const p = it.payload;
  if (p.kind === 'spotlight') return { ...it, payload: { ...p, hold: null } };
  if (p.kind === 'bundle') return { ...it, payload: { ...p, holds: [] } };
  return it;
}

/** Lets go of a removed spotlight's 10-minute holds (they would expire by themselves). */
export async function releaseOrderHolds(it: OrderItem): Promise<void> {
  const p = it.payload;
  const ids = p.kind === 'spotlight' ? (p.hold ? [p.hold] : []) : p.kind === 'bundle' ? p.holds : [];
  if (ids.length === 0) return;
  try {
    const c = await getFreshAuthedClient();
    if (!c) return;
    await Promise.all(ids.map((id) => c.rpc('release_spotlight_hold', { p_hold: id })));
  } catch { /* a hold expires by itself in 10 minutes */ }
}

/**
 * After a successful checkout: every item with a filled set-up is sent with its own entitlement (email: kind
 * email and the same scope; social: kind social and the same package; each entitlement taken once, in order).
 * A refused set-up never undoes the order: the item just waits in Your purchases.
 */
export async function finishSetups(conferenceId: string, items: OrderItem[], answer: CheckoutAnswer): Promise<SetupResult[]> {
  const all = answer.entitlements ?? [];
  const pool = [...all];
  /** The order's own packs first (source_kind 'order'), so a bundle's parts are never used up here. */
  const take = (pred: (e: OrderEntitlement) => boolean): OrderEntitlement | null => {
    let ix = pool.findIndex((e) => pred(e) && e.source_kind === 'order');
    if (ix < 0) ix = pool.findIndex((e) => pred(e) && !e.source_kind);
    return ix < 0 ? null : pool.splice(ix, 1)[0];
  };
  const out: SetupResult[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    const p = it.payload;
    if (p.kind === 'spotlight') { out.push({ key: it.key, state: 'booked' }); continue; }
    if (p.kind === 'bundle') {
      // Its spotlights are booked; an email or Instagram part it came with waits to be set up later.
      const pid = answer.items?.find((x) => x.index === i)?.purchase_id ?? null;
      const extras = !!pid && all.some((e) => e.purchase_id === pid);
      out.push({ key: it.key, state: extras ? 'later' : 'booked' });
      continue;
    }
    try {
      if (p.kind === 'email') {
        const ent = take((e) => e.kind === 'email' && e.scope === p.scope);
        const v = it.setup?.email;
        if (!ent || !v) { out.push({ key: it.key, state: 'later', entitlementId: ent?.id }); continue; }
        const a = await requestMarketingEmail({
          conferenceId, scope: p.scope, heading: v.heading, body: v.body, buttonLabel: v.buttonLabel, buttonUrl: v.buttonUrl,
          topUp: false, entitlementId: ent.id,
        });
        if (a.ok !== true) saveSetupDraft(ent.id, { email: v }); // what was typed waits in Your purchases
        out.push(a.ok === true ? { key: it.key, state: 'sent' } : { key: it.key, state: 'later', entitlementId: ent.id, message: typeof a.message === 'string' ? a.message : undefined });
      } else {
        const ent = take((e) => e.kind === 'social' && e.package === p.package);
        const v = it.setup?.social;
        if (!ent || !v) { out.push({ key: it.key, state: 'later', entitlementId: ent?.id }); continue; }
        const a = await orderSocial({ conferenceId, pkg: p.package, message: v.message, images: v.images, topUp: false, entitlementId: ent.id });
        if (a.ok !== true) saveSetupDraft(ent.id, { social: v }); // what was typed waits in Your purchases
        out.push(a.ok === true ? { key: it.key, state: 'sent' } : { key: it.key, state: 'later', entitlementId: ent.id, message: typeof a.message === 'string' ? a.message : undefined });
      }
    } catch (e) {
      out.push({ key: it.key, state: 'later', message: friendlyError(e, 'It could not be sent yet. Set it up in Your purchases.') });
    }
  }
  return out;
}

// ── The order in this tab: sessionStorage per conference, in memory when storage is blocked ──────────────

const memory: Record<string, OrderItem[]> = {};
const listeners = new Set<() => void>();
const storageKey = (conferenceId: string) => `gv-marketing-order:${conferenceId}`;

function readOrder(conferenceId: string): OrderItem[] {
  try {
    const raw = window.sessionStorage.getItem(storageKey(conferenceId));
    if (raw) {
      const v = JSON.parse(raw) as unknown;
      if (Array.isArray(v)) return v as OrderItem[];
    }
  } catch { /* blocked storage: the in-memory copy */ }
  return memory[conferenceId] ?? [];
}

function writeOrder(conferenceId: string, items: OrderItem[]): void {
  memory[conferenceId] = items;
  try {
    if (items.length === 0) window.sessionStorage.removeItem(storageKey(conferenceId));
    else window.sessionStorage.setItem(storageKey(conferenceId), JSON.stringify(items));
  } catch { /* in memory only */ }
  listeners.forEach((l) => l());
}

export function useMarketingOrder(conferenceId: string | null) {
  const [items, setItems] = useState<OrderItem[]>([]);
  useEffect(() => {
    if (!conferenceId) return undefined;
    const sync = () => setItems(readOrder(conferenceId));
    void Promise.resolve().then(sync);
    listeners.add(sync);
    return () => { listeners.delete(sync); };
  }, [conferenceId]);

  const add = useCallback((it: OrderItem) => {
    if (!conferenceId) return;
    writeOrder(conferenceId, [...readOrder(conferenceId), it]);
  }, [conferenceId]);
  /** Replaces the item with the same key (or adds it when it is gone). */
  const update = useCallback((it: OrderItem) => {
    if (!conferenceId) return;
    const cur = readOrder(conferenceId);
    writeOrder(conferenceId, cur.some((x) => x.key === it.key) ? cur.map((x) => (x.key === it.key ? it : x)) : [...cur, it]);
  }, [conferenceId]);
  const remove = useCallback((key: string) => {
    if (!conferenceId) return;
    writeOrder(conferenceId, readOrder(conferenceId).filter((x) => x.key !== key));
  }, [conferenceId]);
  const clear = useCallback(() => {
    if (!conferenceId) return;
    writeOrder(conferenceId, []);
  }, [conferenceId]);

  return { items, add, update, remove, clear };
}

export type MarketingOrder = ReturnType<typeof useMarketingOrder>;
