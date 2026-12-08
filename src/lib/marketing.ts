'use client';

// The marketing Store (gift 14, 6 Dec 2026; scope: claude/marketing-store-scope.md). Every price, bundle and
// entitlement comes from marketing_catalog(p_conf); the client never types a price. Email packs are
// request_paid_announcement, Instagram orders order_social (the database emails info@gavelling.com), the
// conference's orders my_social_orders, and /admin reads admin_social_orders / admin_set_social_order.
// Gift 14: 75% off ONE marketing purchase per conference while sale.open; "price" is what the buyer pays now,
// "credits" the full price. A short buy answers {ok:false, need_credits} like the spotlight RPCs, so the
// Store's useStoreBuy top-up flow works unchanged.

import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { supabase as anon } from '@/lib/supabase';
import { UserFacingError, friendlyError } from '@/lib/friendlyError';

// ── Types ──────────────────────────────────────────────────────────────────

export type EmailScope = 'city' | 'country' | 'world';
export type SocialPackage = 'story' | 'post' | 'reel' | 'story_post' | 'post_reel' | 'reel_pack' | 'double_post' | 'social_week';
export type SocialStatus = 'ordered' | 'in_progress' | 'posted' | 'cancelled';

export interface MarketingSale {
  live: boolean;
  open: boolean;
  pct: number;
  ends_at: string | null;
  used: boolean;
  used_kind: string | null;
  used_at: string | null;
}

export interface EmailOffer {
  scope: EmailScope;
  label: string;
  credits: number;
  price: number;
  available: boolean;
  /** The city or country name, or the reason it is not available. */
  target: string | null;
}

export interface SocialOffer {
  package: SocialPackage;
  label: string;
  items: Record<string, number>;
  items_text: string;
  credits: number;
  price: number;
  is_bundle: boolean;
  /** What its pieces cost one by one. */
  alone: number | null;
}

export interface MarketingBundle {
  kind: string;
  label: string;
  credits: number;
  alone: number | null;
  price: number;
  /** Spotlight days per placement: { homepage: 14, explore: 28 }. */
  spec: Record<string, number>;
  email_scope: 'country' | 'world' | null;
  social: Record<string, number> | null;
  social_text: string | null;
  unlimited_email: boolean;
  cancellable: boolean;
  /** 'full', 'visibility' or 'email'. */
  group: string;
}

export interface Entitlement {
  id: string;
  kind: 'email' | 'social';
  scope: EmailScope | null;
  items: Record<string, number> | null;
  items_text: string | null;
  source_kind: string | null;
  source_label: string | null;
  created_at: string | null;
  /** A social entitlement's package ("post"), with its label ("Post"). */
  package: string | null;
  package_label: string | null;
  /** What was paid for it in an order (0 when it came free in a bundle). */
  paid_credits: number;
  /** The purchase it came from, when the catalogue sends it. */
  purchase_id: string | null;
}

export interface MarketingCatalog {
  /** A demo conference: it cannot send emails to MUNers. */
  demo: boolean;
  sale: MarketingSale;
  email: EmailOffer[];
  social: SocialOffer[];
  bundles: MarketingBundle[];
  entitlements: Entitlement[];
}

export interface SocialOrder {
  id: string;
  package: string;
  label: string;
  items: Record<string, number> | null;
  items_text: string | null;
  message: string;
  images: string[];
  credits: number;
  full_credits: number;
  status: SocialStatus;
  created_at: string;
  updated_at: string | null;
  /** The sentence Gavelling wrote when it cancelled the order. */
  cancel_reason: string | null;
}

export interface AdminSocialOrder extends SocialOrder {
  conference_id: string;
  conference: string;
  acronym: string | null;
  slug: string | null;
  is_demo: boolean;
  contact_email: string | null;
  requested_by_name: string | null;
  from_bundle: boolean;
  admin_note: string | null;
  /** Cancelling gives credits back to the conference (false: the pieces go back to Your purchases). */
  refundable: boolean;
  /** The reason the team gave when it cancelled, shown to the organiser. */
  cancel_reason: string | null;
}

/** The answer of every marketing write (the Store's shape: ok, message, need_credits). */
export interface MarketingAnswer {
  ok?: boolean;
  message?: string;
  need_credits?: number;
  includes_email?: boolean;
  includes_social?: boolean;
  [k: string]: unknown;
}

// ── Calls ──────────────────────────────────────────────────────────────────

const SESSION = 'Your session has expired. Refresh the page and sign in again.';

async function client() {
  const c = await getFreshAuthedClient();
  if (!c) throw new UserFacingError(SESSION);
  return c;
}

async function rpc(fn: string, args: Record<string, unknown>, fallback: string): Promise<unknown> {
  try {
    const c = await client();
    const { data, error } = await c.rpc(fn, args);
    if (error) throw new UserFacingError(friendlyError(error, fallback));
    return data;
  } catch (e) {
    throw new UserFacingError(friendlyError(e, fallback));
  }
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const rec = (v: unknown): Record<string, number> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, number> : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The catalogue for one conference, or with null the public prices and whether gift 14 is live (anyone,
 *  signed out too: /store reads it so). */
export async function fetchMarketingCatalog(conferenceId: string | null): Promise<MarketingCatalog> {
  const fail = 'Could not read the Store. Refresh the page to try again.';
  let raw: unknown;
  if (conferenceId) {
    raw = await rpc('marketing_catalog', { p_conf: conferenceId }, fail);
  } else {
    const { data, error } = await anon.rpc('marketing_catalog', { p_conf: null });
    if (error) throw new UserFacingError(friendlyError(error, fail));
    raw = data;
  }
  const d = (raw ?? {}) as Record<string, unknown>;
  const s = (d.sale ?? {}) as Record<string, unknown>;
  return {
    demo: d.demo === true,
    sale: {
      live: s.live === true, open: s.open === true, pct: num(s.pct, 75), ends_at: str(s.ends_at),
      used: s.used === true, used_kind: str(s.used_kind), used_at: str(s.used_at),
    },
    email: arr(d.email).map((x) => {
      const o = x as Record<string, unknown>;
      return { scope: o.scope as EmailScope, label: str(o.label) ?? '', credits: num(o.credits), price: num(o.price, num(o.credits)), available: o.available !== false, target: str(o.target) };
    }),
    social: arr(d.social).map((x) => {
      const o = x as Record<string, unknown>;
      return {
        package: o.package as SocialPackage, label: str(o.label) ?? '', items: rec(o.items) ?? {}, items_text: str(o.items_text) ?? '',
        credits: num(o.credits), price: num(o.price, num(o.credits)), is_bundle: o.is_bundle === true, alone: typeof o.alone === 'number' ? o.alone : null,
      };
    }),
    bundles: arr(d.bundles).map((x): MarketingBundle => {
      const o = x as Record<string, unknown>;
      return {
        kind: str(o.kind) ?? '', label: str(o.label) ?? '', credits: num(o.credits), alone: typeof o.alone === 'number' ? o.alone : null,
        price: num(o.price, num(o.credits)), spec: rec(o.spec) ?? {}, email_scope: (o.email_scope === 'country' || o.email_scope === 'world') ? o.email_scope : null,
        social: rec(o.social), social_text: str(o.social_text), unlimited_email: o.unlimited_email === true, cancellable: o.cancellable === true,
        group: str(o.group) ?? 'visibility',
      };
    })
      // Cheapest first everywhere the catalogue is read (prompt 50); a stable sort keeps the catalogue order on ties.
      .sort((a, b) => a.credits - b.credits),
    entitlements: arr(d.entitlements).map((x) => {
      const o = x as Record<string, unknown>;
      return {
        id: str(o.id) ?? '', kind: o.kind === 'social' ? 'social' : 'email', scope: (str(o.scope) as EmailScope | null), items: rec(o.items),
        items_text: str(o.items_text), source_kind: str(o.source_kind), source_label: str(o.source_label), created_at: str(o.created_at),
        package: str(o.package), package_label: str(o.package_label), paid_credits: num(o.paid_credits), purchase_id: str(o.purchase_id),
      };
    }),
  };
}

/** The email pack: free with an unused email entitlement of that scope. */
export async function requestMarketingEmail(args: {
  conferenceId: string; scope: EmailScope; heading: string; body: string; buttonLabel: string; buttonUrl: string | null;
  topUp: boolean; entitlementId?: string | null;
}): Promise<MarketingAnswer> {
  const d = await rpc('request_paid_announcement', {
    p_conf: args.conferenceId, p_scope: args.scope, p_heading: args.heading, p_body: args.body,
    p_button_label: args.buttonLabel, p_button_url: args.buttonUrl, p_top_up: args.topUp, p_entitlement: args.entitlementId ?? null,
  }, 'Your email could not be sent for review. Try again in a moment.');
  return (d ?? {}) as MarketingAnswer;
}

/** An Instagram order: free with an unused social entitlement (then the package is ignored). */
export async function orderSocial(args: {
  conferenceId: string; pkg: SocialPackage; message: string; images: string[]; topUp: boolean; entitlementId?: string | null;
}): Promise<MarketingAnswer> {
  const d = await rpc('order_social', {
    p_conf: args.conferenceId, p_package: args.pkg, p_message: args.message, p_images: args.images,
    p_top_up: args.topUp, p_entitlement: args.entitlementId ?? null,
  }, 'Your order could not be sent. Try again in a moment.');
  return (d ?? {}) as MarketingAnswer;
}

function readOrder(x: unknown): SocialOrder {
  const o = x as Record<string, unknown>;
  const status = (['ordered', 'in_progress', 'posted', 'cancelled'] as SocialStatus[]).includes(o.status as SocialStatus) ? o.status as SocialStatus : 'ordered';
  return {
    id: str(o.id) ?? '', package: str(o.package) ?? '', label: str(o.label) ?? '', items: rec(o.items), items_text: str(o.items_text),
    message: str(o.message) ?? '', images: arr(o.images).filter((p): p is string => typeof p === 'string'),
    credits: num(o.credits), full_credits: num(o.full_credits, num(o.credits)), status,
    created_at: str(o.created_at) ?? '', updated_at: str(o.updated_at), cancel_reason: str(o.cancel_reason),
  };
}

export async function fetchMySocialOrders(conferenceId: string): Promise<SocialOrder[]> {
  const d = (await rpc('my_social_orders', { p_conf: conferenceId }, 'Could not read your Instagram orders.') ?? {}) as Record<string, unknown>;
  if (d.ok === false) throw new UserFacingError(str(d.message) ?? 'Could not read your Instagram orders.');
  return arr(d.items).map(readOrder);
}

export async function fetchAdminSocialOrders(status: SocialStatus | null): Promise<AdminSocialOrder[]> {
  const d = await rpc('admin_social_orders', { p_status: status }, 'Could not read the Instagram orders.');
  return arr(d).map((x) => {
    const o = x as Record<string, unknown>;
    return {
      ...readOrder(x), conference_id: str(o.conference_id) ?? '', conference: str(o.conference) ?? '', acronym: str(o.acronym), slug: str(o.slug),
      is_demo: o.is_demo === true, contact_email: str(o.contact_email), requested_by_name: str(o.requested_by_name),
      from_bundle: o.from_bundle === true, admin_note: str(o.admin_note),
      refundable: o.refundable === true, cancel_reason: str(o.cancel_reason),
    };
  });
}

export async function adminSetSocialOrder(id: string, status: SocialStatus, note: string | null): Promise<MarketingAnswer> {
  const d = await rpc('admin_set_social_order', { p_id: id, p_status: status, p_note: note }, 'Could not update the order.');
  return (d ?? {}) as MarketingAnswer;
}

/** /admin: cancel an order with the reason the organiser reads (1 to 500 characters). Credits or pieces go back. */
export async function adminCancelSocialOrder(id: string, reason: string): Promise<{ ok: boolean; message?: string; field?: string }> {
  const d = (await rpc('admin_cancel_social_order', { p_id: id, p_reason: reason }, 'Could not cancel the order.') ?? {}) as Record<string, unknown>;
  return { ok: d.ok === true, message: str(d.message) ?? undefined, field: str(d.field) ?? undefined };
}

// ── Pictures for an Instagram order ────────────────────────────────────────

export const SOCIAL_IMAGE_BUCKET = 'conference-documents';
export const SOCIAL_MAX_IMAGES = 6;
const SOCIAL_MAX_BYTES = 10 * 1024 * 1024;

/** Uploads one picture (JPG or PNG only, 10 MB; the bucket does not take WebP, so the original goes up as is)
 *  to conference-documents/<conference>/social/<uuid>-<name>, and answers its path. */
export async function uploadSocialImage(conferenceId: string, file: File): Promise<string> {
  const okType = file.type === 'image/jpeg' || file.type === 'image/png' || /\.(jpe?g|png)$/i.test(file.name);
  if (!okType) throw new UserFacingError('Add a JPG or PNG picture.');
  if (file.size > SOCIAL_MAX_BYTES) throw new UserFacingError('That picture is larger than 10 MB. Add a smaller one.');
  const safe = file.name.normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(-80) || 'picture.jpg';
  const path = `${conferenceId}/social/${crypto.randomUUID()}-${safe}`;
  const c = await client();
  const { error } = await c.storage.from(SOCIAL_IMAGE_BUCKET).upload(path, file, {
    contentType: file.type || (/\.png$/i.test(file.name) ? 'image/png' : 'image/jpeg'), upsert: false,
  });
  if (error) throw new UserFacingError(friendlyError(error, 'That picture could not be added. Try another one.'));
  return path;
}

/** A signed link to one order picture, made at the moment it is opened. */
export async function signedSocialImageUrl(path: string): Promise<string | null> {
  try {
    const c = await client();
    const { data, error } = await c.storage.from(SOCIAL_IMAGE_BUCKET).createSignedUrl(path, 600);
    return error ? null : data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

// ── The sale tag ───────────────────────────────────────────────────────────

/** A price is on sale when what the buyer pays now is below the full price. */
export function onSale(o: { price: number; credits: number }): boolean {
  return o.price < o.credits;
}

/** The database's rule for the single spotlight while the gift 14 discount is open: ceil(full x 0.25). */
export function salePrice(full: number, sale: MarketingSale | null | undefined): number {
  return sale?.open ? Math.ceil(full * (1 - (sale.pct || 75) / 100)) : full;
}

export const SOCIAL_STATUS_WORDS: Record<SocialStatus, string> = {
  ordered: 'Ordered', in_progress: 'In progress', posted: 'Posted', cancelled: 'Cancelled',
};
