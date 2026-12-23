'use client';

// Your purchases > the hub (prompt 53; board https://claude.ai/artifact/YYjAiRDbPMCSicct4MCvBx, artboard Purchases).
// LEFT: every paid piece waiting to be set up (a bundle's email and Instagram parts as one row per bundle
// purchase, an order's email or Instagram pack as its own row), then the marketing already sent (Instagram
// orders and announcements). RIGHT: the selected one. A waiting email is written with the shared
// AnnouncementForm and sent with request_paid_announcement and its entitlement (free); a waiting Instagram
// piece with the shared InstagramBrief and order_social with its entitlement. Each part is sent on its own;
// what was typed is kept per entitlement (localStorage gv-setup-draft:<id>) until its own send. Sent pieces are
// read only. ?setup=<entitlement id> opens on that piece (the order pop-up's "Set up ..."), then leaves the URL.
// The catalogue lists only unused entitlements without their purchase, so a bundle's parts are grouped by the
// bundle and the moment they were made (one transaction), and the parts already used count as done.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Mail, Package, Users } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import {
  fetchMySocialOrders, orderSocial, requestMarketingEmail,
  type EmailScope, type Entitlement, type MarketingCatalog, type SocialOrder, type SocialPackage,
} from '@/lib/marketing';
import { loadMyAnnouncements, placeName, statusWords, type AnnouncementItem } from '@/lib/paidAnnouncements';
import { clearSetupDraft, loadSetupDraft, saveSetupDraft, type SetupDraft } from '@/lib/marketingOrder';
import AnnouncementForm, { emailWho } from '../communications/AnnouncementForm';
import InstagramBrief, { type BriefValue } from './InstagramBrief';
import { InstagramGlyph } from './order/orderKit';
import { FOREST, INK, INK_SOFT } from './storeKit';
import type { StoreAnswer } from './storeApi';

const AMBER = '#8A5A00';
const SCOPE_WORD: Record<string, string> = { world: 'World', country: 'Country', city: 'City' };
const SOCIAL_LINE: Record<string, string> = { ordered: 'With Gavelling for review', in_progress: 'In progress', posted: 'Posted', cancelled: 'Cancelled' };

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** One step of a bundle, or a lone piece: its key is the entitlement id, or "spots:<group>" for the spotlights. */
interface Part {
  key: string;
  kind: 'spotlights' | 'email' | 'social';
  title: string;
  ent: Entitlement | null;
}

type Row =
  | { kind: 'bundle'; key: string; title: string; label: string; parts: Part[]; total: number }
  | { kind: 'piece'; key: string; part: Part }
  | { kind: 'social'; key: string; order: SocialOrder }
  | { kind: 'ann'; key: string; item: AnnouncementItem };

function partTitle(e: Entitlement): string {
  if (e.kind === 'email') return `${SCOPE_WORD[e.scope ?? 'world'] ?? 'World'} email`;
  return `Instagram ${e.package_label || cap(e.items_text ?? 'pieces')}`;
}

const CSS = `
.gv-ph{display:grid;grid-template-columns:290px minmax(0,1fr);gap:22px;align-items:start}
.gv-ph-list{display:flex;flex-direction:column;gap:6px}
.gv-ph-label{margin:0 0 4px;font-size:13px;font-weight:600;color:${INK_SOFT}}
.gv-ph-row{display:flex;align-items:flex-start;gap:10px;width:100%;padding:12px 14px;border-radius:14px;border:none;background:transparent;text-align:left;font-family:inherit;color:${INK};cursor:pointer}
.gv-ph-row:hover{background:rgba(27,56,40,0.05)}
.gv-ph-row[aria-current="true"]{background:#FFFFFF;box-shadow:0 1px 0 rgba(27,56,40,0.06),0 10px 28px -18px rgba(27,56,40,0.45)}
.gv-ph-row:focus{outline:none}
.gv-ph-row:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-ph-dot{flex:none;width:8px;height:8px;border-radius:4px;background:#C8372D;margin-top:7px}
.gv-ph-ico{flex:none;display:inline-flex;margin-top:1px}
.gv-ph-row b{display:block;font-size:14px;font-weight:700;overflow-wrap:anywhere}
.gv-ph-row small{display:block;font-size:12.5px;color:${INK_SOFT};margin-top:2px}
.gv-ph-card{background:#FFFFFF;border-radius:18px;padding:24px 26px;box-shadow:0 1px 0 rgba(27,56,40,0.06),0 18px 40px -28px rgba(27,56,40,0.45);display:flex;flex-direction:column;gap:16px;min-width:0}
.gv-ph-top{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}
.gv-ph-eyebrow{margin:0;font-size:12px;font-weight:700;color:${INK_SOFT}}
.gv-ph-title{margin:2px 0 0;font-size:22px;font-weight:800;letter-spacing:-0.01em;color:${INK}}
.gv-ph-parts{display:flex;gap:8px;flex-wrap:wrap}
.gv-ph-part{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:104px;padding:8px 10px;border-radius:12px;border:1px solid #E6DFCF;background:#FFFFFF;font-family:inherit;text-align:left;cursor:pointer;color:${INK}}
.gv-ph-part[data-state="now"]{border:2px solid ${FOREST};padding:7px 9px}
.gv-ph-part b{font-size:12.5px;font-weight:700}
.gv-ph-part small{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:${INK_SOFT}}
.gv-ph-part[data-state="done"] small{color:${FOREST}}
.gv-ph-part:focus{outline:none}
.gv-ph-part:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-ph-who{display:flex;align-items:center;gap:8px;margin:0;font-size:13px;color:${INK_SOFT}}
.gv-ph-foot{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding-top:14px;border-top:1px solid #EFE9DC}
.gv-ph-btn,.gv-ph-btn2{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 20px;border-radius:12px;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap}
.gv-ph-btn{border:0;background:${FOREST};box-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 1px 2px rgba(16,34,24,0.4);color:#FFFFFF;margin-left:auto}
.gv-ph-btn:disabled{opacity:.5;cursor:default}
.gv-ph-btn2{border:0;box-shadow:inset 0 0 0 1px rgba(28,20,16,0.18),0 1px 1px rgba(28,20,16,0.06);background:#FFFFFF;color:${INK}}
.gv-ph-p{margin:0;font-size:14px;line-height:1.55;color:${INK};white-space:pre-wrap;overflow-wrap:anywhere}
.gv-ph-done{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;padding:30px 10px}
.gv-ph-disc{width:56px;height:56px;border-radius:28px;background:#E7EFE9;color:${FOREST};display:grid;place-items:center}
@media (max-width:899px){.gv-ph{grid-template-columns:1fr}}
`;

export default function PurchasesHub({ conference, catalog, refreshKey, afterBuy }: {
  conference: { id: string; slug: string; full_name: string; acronym: string | null };
  catalog: MarketingCatalog | null;
  refreshKey: number;
  /** Re-reads the Store (catalogue, balances, the set-up count) after a send. */
  afterBuy: (a?: StoreAnswer) => void;
}) {
  const [orders, setOrders] = useState<SocialOrder[]>([]);
  const [anns, setAnns] = useState<AnnouncementItem[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [allDone, setAllDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const [brief, setBrief] = useState<BriefValue | null>(null);
  /** Entitlement ids with a saved draft, for "Draft saved" in the list. */
  const [drafts, setDrafts] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let alive = true;
    void fetchMySocialOrders(conference.id).then((o) => { if (alive) setOrders(o); }, () => {});
    void loadMyAnnouncements(conference.id).then((a) => { if (alive && a.kind === 'ok') setAnns(a.data); });
    return () => { alive = false; };
  }, [conference.id, refreshKey]);

  // ── The rows ──────────────────────────────────────────────────────────
  const rows: Row[] = useMemo(() => {
    const ents = catalog?.entitlements ?? [];
    const out: Row[] = [];
    const groups = new Map<string, Entitlement[]>();
    for (const e of ents) {
      const bundle = catalog?.bundles.find((b) => b.kind === e.source_kind);
      if (!bundle) {
        out.push({ kind: 'piece', key: `ent:${e.id}`, part: { key: `ent:${e.id}`, kind: e.kind, title: partTitle(e), ent: e } });
        continue;
      }
      const g = e.purchase_id ?? `${e.source_kind}|${(e.created_at ?? '').slice(0, 19)}`;
      groups.set(g, [...(groups.get(g) ?? []), e]);
    }
    const bundleRows: Row[] = [];
    for (const [g, list] of groups) {
      const b = catalog?.bundles.find((x) => x.kind === list[0].source_kind);
      if (!b) continue;
      const parts: Part[] = [];
      if (Object.values(b.spec).some((d) => d > 0)) parts.push({ key: `spots:${g}`, kind: 'spotlights', title: 'Spotlights', ent: null });
      const emails = list.filter((e) => e.kind === 'email');
      const socials = list.filter((e) => e.kind === 'social');
      if (b.email_scope) {
        if (emails.length > 0) emails.forEach((e) => parts.push({ key: `ent:${e.id}`, kind: 'email', title: partTitle(e), ent: e }));
        else parts.push({ key: `sent-email:${g}`, kind: 'email', title: `${SCOPE_WORD[b.email_scope] ?? 'World'} email`, ent: null });
      }
      if (b.social) {
        if (socials.length > 0) socials.forEach((e) => parts.push({ key: `ent:${e.id}`, kind: 'social', title: partTitle(e), ent: e }));
        else parts.push({ key: `sent-social:${g}`, kind: 'social', title: 'Instagram', ent: null });
      }
      bundleRows.push({ kind: 'bundle', key: `bundle:${g}`, title: `${b.label} bundle`, label: list[0].source_label ?? b.label, parts, total: parts.length });
    }
    return [
      ...bundleRows,
      ...out,
      ...orders.map((o): Row => ({ kind: 'social', key: `order:${o.id}`, order: o })),
      ...anns.map((a): Row => ({ kind: 'ann', key: `ann:${a.id}`, item: a })),
    ];
  }, [catalog, orders, anns]);

  const waitingKeys = useMemo(() => rows.flatMap((r) => (r.kind === 'bundle' ? r.parts.filter((p) => p.ent).map((p) => p.key) : r.kind === 'piece' ? [r.key] : [])), [rows]);
  const rowOf = useCallback((key: string | null): Row | null => {
    if (!key) return null;
    return rows.find((r) => r.key === key || (r.kind === 'bundle' && r.parts.some((p) => p.key === key))) ?? null;
  }, [rows]);

  // Drafts present for the waiting pieces.
  useEffect(() => {
    const next: Record<string, boolean> = {};
    for (const k of waitingKeys) { const id = k.slice(4); if (loadSetupDraft(id)) next[id] = true; }
    void Promise.resolve().then(() => setDrafts(next));
  }, [waitingKeys]);

  // ?setup=<entitlement id> once, else the first waiting piece, else the first row.
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (arrived || !catalog) return;
    const url = new URL(window.location.href);
    const want = url.searchParams.get('setup');
    if (want) {
      url.searchParams.delete('setup');
      replaceUrlInPlace(url.pathname + url.search + url.hash);
    }
    const first = want && waitingKeys.includes(`ent:${want}`) ? `ent:${want}` : waitingKeys[0] ?? rows[0]?.key ?? null;
    void Promise.resolve().then(() => { setSel(first); setArrived(true); });
  }, [arrived, catalog, waitingKeys, rows]);

  // The rows can land after the catalogue (the orders read is separate): whenever nothing valid is selected
  // and there is something to show, take the first waiting piece, else the first row.
  useEffect(() => {
    if (!arrived || allDone || rows.length === 0) return;
    if (sel && rowOf(sel)) return;
    const next = waitingKeys[0] ?? rows[0].key;
    void Promise.resolve().then(() => setSel(next));
  }, [arrived, allDone, rows, sel, rowOf, waitingKeys]);

  const row = rowOf(sel);
  const part: Part | null = row?.kind === 'bundle' ? row.parts.find((p) => p.key === sel) ?? row.parts.find((p) => p.ent) ?? row.parts[0] ?? null : row?.kind === 'piece' ? row.part : null;
  const ent = part?.ent ?? null;
  const draft: SetupDraft | null = ent ? loadSetupDraft(ent.id) : null;

  const choose = (key: string) => {
    setAllDone(false);
    setFieldError(null);
    setBrief(null);
    const r = rowOf(key);
    if (r?.kind === 'bundle' && r.key === key) { setSel(r.parts.find((p) => p.ent)?.key ?? r.parts[0]?.key ?? key); return; }
    setSel(key);
  };

  /** Back: the previous part of this purchase, else the previous row. */
  const back = () => {
    if (!row) return;
    if (row.kind === 'bundle' && part) {
      const ix = row.parts.findIndex((p) => p.key === part.key);
      if (ix > 0) { choose(row.parts[ix - 1].key); return; }
    }
    const rix = rows.findIndex((r) => r.key === row.key);
    if (rix > 0) choose(rows[rix - 1].key);
  };

  /** After a send: the next waiting part of the same purchase, else the next waiting piece, else all done. */
  const goNext = (sentKey: string) => {
    const rest = waitingKeys.filter((k) => k !== sentKey);
    const same = row?.kind === 'bundle' ? row.parts.find((p) => p.ent && p.key !== sentKey)?.key : undefined;
    const after = waitingKeys.slice(waitingKeys.indexOf(sentKey) + 1).find((k) => k !== sentKey);
    const next = same ?? after ?? rest[0] ?? null;
    setFieldError(null);
    setBrief(null);
    if (next) setSel(next);
    else setAllDone(true);
  };

  const done = (e: Entitlement, a: { ok?: boolean; message?: unknown }) => {
    notifyOk(typeof a.message === 'string' && a.message ? a.message : 'Sent for review', 'store');
    clearSetupDraft(e.id);
    setDrafts((d) => { const n = { ...d }; delete n[e.id]; return n; });
    goNext(`ent:${e.id}`);
    afterBuy();
    window.dispatchEvent(new Event('gv-store-pending-changed'));
  };

  const sendEmail = async (v: { heading: string; body: string; buttonLabel: string; buttonUrl: string }) => {
    if (!ent || busy) return;
    setBusy(true);
    setFieldError(null);
    try {
      const a = await requestMarketingEmail({
        conferenceId: conference.id, scope: (ent.scope ?? 'world') as EmailScope, heading: v.heading, body: v.body,
        buttonLabel: v.buttonLabel, buttonUrl: v.buttonUrl, topUp: false, entitlementId: ent.id,
      });
      if (a.ok === true) done(ent, a);
      else if (typeof a.field === 'string') setFieldError({ field: a.field, message: typeof a.message === 'string' ? a.message : 'Check this field.' });
      else notifyErr(typeof a.message === 'string' ? a.message : 'Your email could not be sent for review. Try again in a moment.');
    } catch (e) {
      notifyErr(friendlyError(e, 'Your email could not be sent for review. Try again in a moment.'));
    } finally {
      setBusy(false);
    }
  };

  const sendSocial = async () => {
    if (!ent || busy || !brief?.ready) return;
    setBusy(true);
    try {
      const a = await orderSocial({
        conferenceId: conference.id, pkg: (ent.package ?? 'post') as SocialPackage, message: brief.message.trim(), images: brief.images,
        topUp: false, entitlementId: ent.id,
      });
      if (a.ok === true) done(ent, a);
      else notifyErr(typeof a.message === 'string' ? a.message : 'Your order could not be sent. Try again in a moment.');
    } catch (e) {
      notifyErr(friendlyError(e, 'Your order could not be sent. Try again in a moment.'));
    } finally {
      setBusy(false);
    }
  };

  const keepDraft = (id: string, d: SetupDraft, empty: boolean) => {
    if (empty) { clearSetupDraft(id); setDrafts((x) => (x[id] ? (() => { const n = { ...x }; delete n[id]; return n; })() : x)); return; }
    saveSetupDraft(id, d);
    setDrafts((x) => (x[id] ? x : { ...x, [id]: true }));
  };

  if (!catalog || rows.length === 0) return null;

  const cityOffer = catalog.email.find((o) => o.scope === 'city');
  const countryOffer = catalog.email.find((o) => o.scope === 'country');
  const city = cityOffer?.available ? cityOffer.target : null;
  const country = countryOffer?.available ? countryOffer.target : null;
  const waitingCount = waitingKeys.length;

  // ── The right card ────────────────────────────────────────────────────
  const partCards = row?.kind === 'bundle' ? (
    <div className="gv-ph-parts" aria-label="Parts of this bundle">
      {row.parts.map((p) => {
        const state = !p.ent ? 'done' : p.key === part?.key ? 'now' : 'next';
        return (
          <button key={p.key} type="button" className="gv-ph-part" data-state={state} aria-current={state === 'now' || undefined} onClick={() => choose(p.key)}>
            <b>{p.title}</b>
            <small>{state === 'done' ? <><Check size={12} strokeWidth={1.8} aria-hidden />Done</> : state === 'now' ? 'Now' : 'Next'}</small>
          </button>
        );
      })}
    </div>
  ) : null;

  let card: React.ReactNode = null;
  if (allDone) {
    card = (
      <div className="gv-ph-done">
        <span className="gv-ph-disc" aria-hidden><Check size={26} strokeWidth={1.8} /></span>
        <h3 className="gv-ph-title">Everything is set up</h3>
        <p className="gv-ph-p" style={{ color: INK_SOFT }}>Our team checks each piece before it goes out. You can follow them in the list.</p>
      </div>
    );
  } else if (row && (row.kind === 'bundle' || row.kind === 'piece') && part) {
    const ix = row.kind === 'bundle' ? row.parts.findIndex((p) => p.key === part.key) + 1 : 1;
    const eyebrow = row.kind === 'bundle' ? `${row.label}, part ${ix} of ${row.total}` : 'From your order';
    if (!ent) {
      card = (
        <>
          <div className="gv-ph-top">
            <div><p className="gv-ph-eyebrow">{eyebrow}</p><h3 className="gv-ph-title">{part.kind === 'spotlights' ? 'Your Spotlights Are Booked' : `Your ${part.title} Is Set Up`}</h3></div>
            {partCards}
          </div>
          <p className="gv-ph-p" style={{ color: INK_SOFT }}>
            {part.kind === 'spotlights' ? 'Their days and description were chosen when you ordered. You can follow them in Your Spotlights below.' : 'It was sent. You can follow it in the list.'}
          </p>
          <div className="gv-ph-foot"><button type="button" className="gv-ph-btn2" onClick={back}>Back</button></div>
        </>
      );
    } else if (ent.kind === 'email') {
      const scope = (ent.scope ?? 'world') as EmailScope;
      card = (
        <>
          <div className="gv-ph-top">
            <div><p className="gv-ph-eyebrow">{eyebrow}</p><h3 className="gv-ph-title">Set Up Your {SCOPE_WORD[scope] ?? 'World'} Email</h3></div>
            {partCards}
          </div>
          <p className="gv-ph-who"><Users size={16} strokeWidth={1.5} aria-hidden />Goes to {emailWho(scope, city, country)}</p>
          {catalog.demo ? <p className="gv-ph-p" style={{ color: INK_SOFT }}>Demo conferences cannot send emails</p> : null}
          <AnnouncementForm
            blocked={catalog.demo}
            key={ent.id}
            conferenceName={conference.full_name}
            acronym={conference.acronym}
            slug={conference.slug}
            scope={scope}
            city={city}
            country={country}
            busy={busy}
            submitLabel="Send for review"
            busyLabel="Sending for review…"
            fieldError={fieldError}
            onEdit={() => { if (fieldError) setFieldError(null); }}
            initial={draft?.email ?? null}
            onChange={(v) => keepDraft(ent.id, { email: v }, !v.heading.trim() && !v.body.trim())}
            onSubmit={(v) => { void sendEmail(v); }}
          />
          <div className="gv-ph-foot"><button type="button" className="gv-ph-btn2" onClick={back}>Back</button></div>
        </>
      );
    } else {
      card = (
        <>
          <div className="gv-ph-top">
            <div><p className="gv-ph-eyebrow">{eyebrow}</p><h3 className="gv-ph-title">Set Up Your Instagram {ent.package_label || cap(ent.items_text ?? 'Pieces')}</h3></div>
            {partCards}
          </div>
          <InstagramBrief
            key={ent.id}
            conferenceId={conference.id}
            initial={draft?.social ?? null}
            onChange={(v) => { setBrief(v); keepDraft(ent.id, { social: { message: v.message, images: v.images } }, !v.message.trim() && v.images.length === 0); }}
          />
          <div className="gv-ph-foot">
            <button type="button" className="gv-ph-btn2" onClick={back}>Back</button>
            <button type="button" className="gv-ph-btn" disabled={busy || !brief?.ready} aria-busy={busy || undefined} onClick={() => { void sendSocial(); }}>
              {busy ? 'Sending…' : 'Send the order'}
            </button>
          </div>
        </>
      );
    }
  } else if (row?.kind === 'social') {
    const o = row.order;
    const again = o.status === 'cancelled' ? catalog.entitlements.find((e) => e.kind === 'social' && (e.package === o.package || !e.package)) ?? null : null;
    card = (
      <>
        <div><p className="gv-ph-eyebrow">{SOCIAL_LINE[o.status]}</p><h3 className="gv-ph-title">Instagram {o.label}</h3></div>
        {o.items_text ? <p className="gv-ph-p" style={{ color: INK_SOFT }}>{cap(o.items_text)}</p> : null}
        {o.status === 'cancelled' && o.cancel_reason ? <p className="gv-ph-p">Gavelling cancelled this order: {o.cancel_reason}</p> : null}
        {o.message ? <><p className="gv-ph-eyebrow">What you asked for</p><p className="gv-ph-p">{o.message}</p></> : null}
        {again ? <div className="gv-ph-foot"><button type="button" className="gv-ph-btn" onClick={() => choose(`ent:${again.id}`)}>Order it again</button></div> : null}
      </>
    );
  } else if (row?.kind === 'ann') {
    const a = row.item;
    card = (
      <>
        <div><p className="gv-ph-eyebrow">{statusWords(a.status)}</p><h3 className="gv-ph-title">{a.heading}</h3></div>
        <p className="gv-ph-who"><Users size={16} strokeWidth={1.5} aria-hidden />To {placeName(a.scope, a.target, a.target_country)}</p>
        <p className="gv-ph-p">{a.body}</p>
        {a.status === 'rejected' && a.reject_reason ? <p className="gv-ph-p">Why: {a.reject_reason}</p> : null}
      </>
    );
  }

  const icon = (r: Row) => {
    if (r.kind === 'bundle') return <Package size={18} strokeWidth={1.5} aria-hidden />;
    if (r.kind === 'piece') return r.part.kind === 'email' ? <Mail size={18} strokeWidth={1.5} aria-hidden /> : <InstagramGlyph size={18} />;
    if (r.kind === 'social') return <InstagramGlyph size={18} />;
    return <Mail size={18} strokeWidth={1.5} aria-hidden />;
  };
  const rowLine = (r: Row): string => {
    if (r.kind === 'bundle') {
      const doneN = r.parts.filter((p) => !p.ent).length;
      const anyDraft = r.parts.some((p) => p.ent && drafts[p.ent.id]);
      return `${doneN} of ${r.total} parts set up${anyDraft ? ' · Draft saved' : ''}`;
    }
    if (r.kind === 'piece') return r.part.ent && drafts[r.part.ent.id] ? 'Draft saved' : 'Needs set up';
    if (r.kind === 'social') return SOCIAL_LINE[r.order.status] ?? '';
    return statusWords(r.item.status);
  };

  return (
    <section className="gv-ph" aria-label="Your marketing">
      <style>{CSS}</style>
      <div className="gv-ph-list">
        <p className="gv-ph-label">{waitingCount > 0 ? `${waitingCount} to set up` : 'Your marketing'}</p>
        {rows.map((r) => {
          const current = !!row && row.key === r.key && !allDone;
          const waiting = r.kind === 'bundle' || r.kind === 'piece';
          return (
            <button key={r.key} type="button" className="gv-ph-row" aria-current={current || undefined} onClick={() => choose(r.key)}>
              {waiting ? <span className="gv-ph-dot" aria-hidden /> : null}
              <span className="gv-ph-ico" style={{ color: waiting ? INK : INK_SOFT }}>{icon(r)}</span>
              <span style={{ minWidth: 0 }}>
                <b>{r.kind === 'bundle' ? r.title : r.kind === 'piece' ? r.part.title : r.kind === 'social' ? `Instagram ${r.order.label}` : r.item.heading}</b>
                <small style={{ color: waiting && rowLine(r) === 'Needs set up' ? AMBER : undefined }}>{rowLine(r)}</small>
              </span>
            </button>
          );
        })}
      </div>
      {card ? <div className="gv-ph-card">{card}</div> : null}
    </section>
  );
}
