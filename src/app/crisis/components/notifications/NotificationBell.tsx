'use client';
// Gavelling Crisis: the notification bell in the top bar. The database writes one row per person
// (docs/crisis/sql/011); this lists them, marks them read and shows a short live pop-up for a new one.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell, Swords, Ship, Eye, Flag, CheckCircle2, XCircle, HelpCircle, ScrollText, MessageCircle, Newspaper,
  CalendarClock, Skull, UserX, User, X, MessagesSquare, TrendingDown, TrendingUp } from 'lucide-react';
import Portal from '@/components/Portal';
import type { Character, CrisisNotification } from '@/lib/crisis/types';
import { crisisError, directiveAuthors, directiveStatuses, listNotifications, markNotificationsRead, meetingCharacters } from '@/lib/crisis/api';
import { useCrisisLive } from '@/lib/crisis/live';
import { crisisBase, useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { Avatar, CK } from '../../crisisKit';
import NotificationDetail, { hasMapDetail, mapNoticeOf } from './NotificationDetail';
import { serverNow } from '@/lib/serverClock';

const POPUP_MS = 6000;
const MAX_POPUPS = 3;

interface Look { icon: ReactNode; color: string; label: string }

/** Each kind has its own colour, icon and small label, so the list reads at a glance. */
function kindLook(n: CrisisNotification): Look {
  const p = { size: 18, strokeWidth: 1.6 };
  const t = n.title.toLowerCase();
  switch (n.kind) {
    case 'unit': return { icon: /ship|fleet|navy|naval|sail|flotilla/.test(t) ? <Ship {...p} /> : <Swords {...p} />, color: CK.red, label: 'Troop movement' };
    case 'reveal': return { icon: <Eye {...p} />, color: '#5B4A8A', label: 'Revealed' };
    case 'territory': return { icon: <Flag {...p} />, color: CK.goldDeep, label: 'Territory' };
    case 'directive_answer':
      if (t.includes('approved')) return { icon: <CheckCircle2 {...p} />, color: CK.ok, label: 'Directive answer' };
      if (t.includes('partly')) return { icon: <CheckCircle2 {...p} />, color: CK.goldMid, label: 'Directive answer' };
      if (t.includes('denied')) return { icon: <XCircle {...p} />, color: CK.danger, label: 'Directive answer' };
      if (t.includes('more detail')) return { icon: <HelpCircle {...p} />, color: '#2F6690', label: 'Directive answer' };
      return { icon: <ScrollText {...p} />, color: CK.inkSoft, label: 'Directive answer' };
    case 'directive_new': return { icon: <ScrollText {...p} />, color: '#A83030', label: 'New directive' };
    case 'directive_note': return { icon: <MessageCircle {...p} />, color: '#2F6690', label: 'Directive note' };
    case 'news': return { icon: <Newspaper {...p} />, color: '#3E6A9A', label: 'News' };
    case 'meeting': return { icon: <CalendarClock {...p} />, color: '#2F6B5A', label: 'Meeting' };
    case 'message': return { icon: <MessagesSquare {...p} />, color: '#2F6690', label: 'Message' };
    // A cabinet's or a character's resources changed (database trigger crisis_resource_log_notice, 4 Dec 2026).
    case 'resource': return / lost /.test(t)
      ? { icon: <TrendingDown {...p} />, color: CK.red, label: 'Resources' }
      : { icon: <TrendingUp {...p} />, color: CK.ok, label: 'Resources' };
    case 'status':
      if (/dead|died|killed|assassinat/.test(t)) return { icon: <Skull {...p} />, color: CK.redDeep, label: 'Character status' };
      if (/arrest|captur|detain|imprison/.test(t)) return { icon: <UserX {...p} />, color: '#C26A1B', label: 'Character status' };
      return { icon: <User {...p} />, color: '#7A5C3E', label: 'Character status' };
    default: return { icon: <Bell {...p} />, color: CK.inkSoft, label: 'Notification' };
  }
}

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return 'Just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} d ago`;
}

/** The directive a notice points at ("?d=<id>" or "directives?d=<id>"). */
const directiveIdOf = (n: CrisisNotification) => /(?:^|[?&])d=([0-9a-f-]{36})/i.exec(n.link ?? '')?.[1] ?? null;
/** Still waiting for someone on the crisis team: a "new directive" notice for anything else is no longer relevant. */
const STILL_OPEN = new Set(['queued', 'claimed', 'awaiting_chair']);
const SEEN_KEY = (crisisId: string) => `gavelling-crisis-bell-seen:${crisisId}`;

const firstLine = (s: string | null) => (s ?? '').split('\n').find((l) => l.trim())?.trim() ?? '';

function IconDisc({ n, size = 36 }: { n: CrisisNotification; size?: number }) {
  const { icon, color } = kindLook(n);
  return <span className="flex-shrink-0 grid place-items-center" aria-hidden style={{ width: size, height: size, borderRadius: '50%', background: color, color: '#fff', boxShadow: '0 2px 6px rgba(27,56,40,0.22)' }}>{icon}</span>;
}

function KindLabel({ n }: { n: CrisisNotification }) {
  const { color, label } = kindLook(n);
  return <span style={{ fontSize: 11, fontWeight: 800, color, lineHeight: 1.3, whiteSpace: 'nowrap' }}>{label}</span>;
}

/** The people a notice is about: their pictures overlap (the author first, then co-authors), with the kind's icon on the corner.
 *  A notice nobody wrote (a map change, a resource) keeps its icon disc. */
function Faces({ n, people }: { n: CrisisNotification; people: Character[] }) {
  if (!people.length) return <IconDisc n={n} />;
  const shown = people.slice(0, 3);
  const SIZE = 34; const STEP = 20;
  return (
    <span className="flex-shrink-0" style={{ position: 'relative', width: SIZE + (shown.length - 1) * STEP, height: SIZE, display: 'block' }}>
      {shown.map((c, i) => (
        <span key={c.id} style={{ position: 'absolute', left: i * STEP, top: 0, lineHeight: 0, borderRadius: '50%', boxShadow: '0 0 0 2px #fff', zIndex: shown.length - i }}>
          <Avatar name={c.name} src={c.picture_url} size={SIZE} />
        </span>
      ))}
      <span style={{ position: 'absolute', right: -6, bottom: -6, zIndex: 5, lineHeight: 0, borderRadius: '50%', boxShadow: '0 0 0 2px #fff' }}><IconDisc n={n} size={20} /></span>
    </span>
  );
}

export default function NotificationBell() {
  const v = useCrisis();
  const router = useRouter();
  const base = crisisBase(v.ref);
  const [items, setItems] = useState<CrisisNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const [popups, setPopups] = useState<CrisisNotification[]>([]);
  const [detail, setDetail] = useState<CrisisNotification | null>(null);
  const [now, setNow] = useState(() => serverNow());
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string> | null>(null);
  // Opening the bell clears its number (owner, 3 Dec 2026); the rows stay highlighted as unread until each is opened.
  const [seenAt, setSeenAt] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => setSeenAt(Number(window.localStorage.getItem(SEEN_KEY(v.ref.id)) ?? 0) || 0), 0);
    return () => window.clearTimeout(t);
  }, [v.ref.id]);
  // Directives the "new directive" notices point at that are dealt with now: those notices leave the bell.
  const [closedDirectives, setClosedDirectives] = useState<Set<string>>(new Set());
  const readStatuses = useCallback(async (rows: CrisisNotification[] | null) => {
    if (!v.staff || !rows) return;
    const ids = [...new Set(rows.filter((r) => r.kind === 'directive_new').map(directiveIdOf).filter((x): x is string => !!x))];
    if (!ids.length) return;
    try {
      const st = await directiveStatuses(v.ref, ids);
      setClosedDirectives(new Set(ids.filter((id) => !STILL_OPEN.has(st.get(id) ?? 'gone'))));
    } catch { /* keep what is shown; the next change tries again */ }
  }, [v.ref, v.staff]);

  // Who wrote the directive a notice is about (their pictures show on it).
  const [authors, setAuthors] = useState<Map<string, string[]>>(new Map());
  const readAuthors = useCallback(async (rows: CrisisNotification[]) => {
    const ids = [...new Set(rows.filter((r) => r.kind === 'directive_new').map(directiveIdOf).filter((x): x is string => !!x))];
    if (!ids.length) return;
    try { const m = await directiveAuthors(v.ref, ids); setAuthors((cur) => new Map([...cur, ...m])); } catch { /* the icon shows instead */ }
  }, [v.ref]);
  // Who is in a meeting a notice is about: the character asking first, then the ones asked (their pictures overlap on the notice).
  const [meetingFolk, setMeetingFolk] = useState<Map<string, string[]>>(new Map());
  const readMeetings = useCallback(async (rows: CrisisNotification[]) => {
    const ids = [...new Set(rows.filter((r) => r.kind === 'meeting' && r.ref_id).map((r) => r.ref_id as string))];
    if (!ids.length) return;
    try { const m = await meetingCharacters(v.ref, ids); setMeetingFolk((cur) => new Map([...cur, ...m])); } catch { /* the icon shows instead */ }
  }, [v.ref]);
  const facesOf = (n: CrisisNotification): Character[] => {
    const id = directiveIdOf(n);
    const ids = n.kind === 'meeting' ? (n.ref_id ? meetingFolk.get(n.ref_id) : null) ?? [] : (id ? authors.get(id) : null) ?? [];
    return ids.map((x) => v.core.characters.find((c) => c.id === x)).filter((c): c is Character => !!c);
  };

  const load = useCallback(async () => {
    try {
      const rows = await listNotifications(v.ref);
      setError(null);
      setItems(rows);
      void readStatuses(rows);
      void readAuthors(rows);
      void readMeetings(rows);
      if (seen.current === null) { seen.current = new Set(rows.map((r) => r.id)); return; }
      const fresh = rows.filter((r) => !seen.current!.has(r.id));
      fresh.forEach((r) => seen.current!.add(r.id));
      const unreadFresh = fresh.filter((r) => !r.read_at);
      if (unreadFresh.length) setPopups((p) => [...unreadFresh, ...p].slice(0, MAX_POPUPS));
    } catch (e) { setError(crisisError(e, 'Could not load notifications.')); }
  }, [v.ref, readStatuses, readAuthors, readMeetings]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  useCrisisLive(v.ref.id, ['crisis_notifications'], () => { void load(); });
  useCrisisLive(v.staff ? v.ref.id : null, ['crisis_directives'], () => { void load(); });

  // Pop-ups leave on their own.
  useEffect(() => {
    if (!popups.length) return;
    const t = setTimeout(() => setPopups((p) => p.slice(0, -1)), POPUP_MS);
    return () => clearTimeout(t);
  }, [popups]);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (r) {
        // Keep the whole panel on screen: on a phone the bell sits mid-bar, so clamp the right edge.
        const panelW = Math.min(380, window.innerWidth - 16);
        setPos({ top: r.bottom + 8, right: Math.min(Math.max(8, window.innerWidth - r.right), Math.max(8, window.innerWidth - panelW - 8)) });
      }
    };
    place();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
    };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  const shown = (items ?? []).filter((n) => !(n.kind === 'directive_new' && closedDirectives.has(directiveIdOf(n) ?? '')));
  const unread = shown.filter((n) => !n.read_at && new Date(n.created_at).getTime() > seenAt).length;
  const openBell = () => {
    setNow(serverNow());
    if (!open) {
      const stamp = serverNow();
      setSeenAt(stamp);
      try { window.localStorage.setItem(SEEN_KEY(v.ref.id), String(stamp)); } catch { /* private mode */ }
    }
    setOpen((o) => !o);
  };

  const markLocal = (ids: string[] | null) => {
    const stamp = new Date().toISOString();
    setItems((cur) => cur && cur.map((n) => (!n.read_at && (!ids || ids.includes(n.id)) ? { ...n, read_at: stamp } : n)));
  };
  const markAll = async () => {
    markLocal(null);
    try { await markNotificationsRead(v.ref); } catch (e) { setError(crisisError(e, 'Could not mark them read.')); void load(); }
  };
  const go = async (n: CrisisNotification) => {
    setOpen(false);
    setPopups((p) => p.filter((x) => x.id !== n.id));
    if (!n.read_at) {
      markLocal([n.id]);
      void markNotificationsRead(v.ref, [n.id]).catch(() => void load());
    }
    // "N changes to the map" opens the map with a pop-up of exactly what happened (replay and breakdown).
    const notice = mapNoticeOf(n);
    if (notice) { router.push(`${base}/map?${notice.since ? 'since' : 'changes'}=${notice.stamp}`); return; }
    // A map change opens a picture of what changed first; "Open the map" is a button inside it.
    if (hasMapDetail(n)) { setDetail(n); return; }
    let link = (n.link ?? '').trim().replace(/^\/+/, '');
    // A resource notice has no link: staff open the Resources page, everyone else the home page at its resources block.
    if (!link && n.kind === 'resource') link = v.staff ? 'resources' : '?resources=1';
    const to = link === '' ? base : link.startsWith('?') ? `${base}${link}` : `${base}/${link}`;
    router.push(to);
  };

  return (
    <>
      <style>{'@keyframes crisisBadgePop { 0% { transform: scale(0.6); opacity: 0.5; } 60% { transform: scale(1.22); opacity: 1; } 100% { transform: scale(1); } } .crisis-bell-badge { animation: crisisBadgePop 220ms cubic-bezier(0.22,1,0.36,1); } @media (prefers-reduced-motion: reduce) { .crisis-bell-badge { animation: none; } }'}</style>
      <button
        ref={btnRef}
        type="button"
        onClick={openBell}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        className="relative grid place-items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8E2424]"
        style={{ width: 36, height: 36, borderRadius: '50%', border: 'none', background: open ? CK.well : 'transparent', color: CK.ink, cursor: 'pointer' }}
      >
        <Bell size={20} strokeWidth={1.5} />
        {unread > 0 && (
          <span key={unread} aria-hidden className="crisis-bell-badge" style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, background: '#D63030', color: '#fff', fontSize: 11, fontWeight: 800, lineHeight: '18px', textAlign: 'center', boxShadow: '0 0 0 2px #EFE3DA', boxSizing: 'border-box' }}>
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && pos && (
        <Portal>
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Notifications"
            className="cm-drop"
            style={{ position: 'fixed', top: pos.top, right: pos.right, zIndex: 70, width: 'min(380px, calc(100vw - 16px))', maxHeight: 'min(70vh, 560px)', display: 'flex', flexDirection: 'column', background: CK.card, borderRadius: 20, boxShadow: CK.shadow, fontFamily: CK.font, overflow: 'hidden' }}
          >
            <div className="flex items-center justify-between" style={{ padding: '14px 16px 10px', gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: CK.ink }}>Notifications</h2>
              <button type="button" onClick={markAll} disabled={!shown.some((n) => !n.read_at)} className="focus:outline-none focus-visible:underline" style={{ border: 'none', background: 'none', padding: 0, fontSize: 13, fontWeight: 700, textDecoration: 'underline', color: shown.some((n) => !n.read_at) ? CK.red : CK.muted, cursor: shown.some((n) => !n.read_at) ? 'pointer' : 'default' }}>
                Mark all read
              </button>
            </div>
            <div style={{ overflowY: 'auto', borderTop: `1px solid ${CK.hair}` }}>
              {items === null ? (
                <p style={{ margin: 0, padding: 16, fontSize: 14, color: CK.muted }}>{error ?? 'Loading'}</p>
              ) : shown.length === 0 ? (
                <p style={{ margin: 0, padding: 16, fontSize: 14, color: CK.inkSoft }}>Nothing yet. News about your crisis will appear here.</p>
              ) : (
                shown.map((n, i) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void go(n)}
                    className="cm-slide-in flex w-full text-left focus:outline-none focus-visible:bg-[rgba(142,36,36,0.1)]"
                    style={{ ['--i' as string]: Math.min(i, 8), gap: 12, padding: '12px 16px 12px 13px', border: 'none', borderLeft: `3px solid ${kindLook(n).color}`, borderBottom: `1px solid ${CK.hair}`, background: n.read_at ? 'transparent' : 'rgba(142,36,36,0.07)', cursor: 'pointer', font: 'inherit' }}
                  >
                    <Faces n={n} people={facesOf(n)} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between" style={{ gap: 8 }}>
                        <KindLabel n={n} />
                        <span style={{ fontSize: 11.5, fontWeight: 600, color: CK.muted, whiteSpace: 'nowrap', flex: 'none' }}>{ago(n.created_at, now)}</span>
                      </span>
                      <b style={{ display: 'block', fontSize: 14, fontWeight: n.read_at ? 600 : 800, color: CK.ink, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{n.title}</b>
                      {firstLine(n.body) && (
                        <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontSize: 13, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{firstLine(n.body)}</span>
                      )}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </Portal>
      )}

      {popups.length > 0 && (
        <Portal>
          <div aria-live="polite" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 64px)', right: 12, zIndex: 250, width: 'min(340px, calc(100vw - 24px))', display: 'flex', flexDirection: 'column', gap: 8, fontFamily: CK.font }}>
            {popups.filter((n) => !(n.kind === 'directive_new' && closedDirectives.has(directiveIdOf(n) ?? ''))).map((n) => (
              <div key={n.id} className="crisis-bell-pop flex items-start" style={{ gap: 10, padding: '10px 10px 10px 12px', background: CK.card, borderRadius: 16, boxShadow: CK.shadow, animation: 'crisisBellIn 260ms cubic-bezier(0.22,1,0.36,1)' }}>
                <button type="button" onClick={() => void go(n)} className="flex flex-1 min-w-0 text-left focus:outline-none" style={{ gap: 10, border: 'none', background: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }}>
                  <Faces n={n} people={facesOf(n)} />
                  <span className="min-w-0 flex-1">
                    <span style={{ display: 'block' }}><KindLabel n={n} /></span>
                    <b style={{ display: 'block', fontSize: 14, fontWeight: 800, color: CK.ink, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{n.title}</b>
                    {firstLine(n.body) && <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontSize: 13, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{firstLine(n.body)}</span>}
                  </span>
                </button>
                <button type="button" aria-label="Dismiss" onClick={() => setPopups((p) => p.filter((x) => x.id !== n.id))} className="focus:outline-none" style={{ border: 'none', background: 'none', padding: 2, color: CK.muted, cursor: 'pointer', lineHeight: 0 }}>
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>
            ))}
            <style>{'@keyframes crisisBellIn { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: none; } } @media (prefers-reduced-motion: reduce) { .crisis-bell-pop { animation: none !important; } }'}</style>
          </div>
        </Portal>
      )}
      {detail && <NotificationDetail n={detail} onClose={() => setDetail(null)} />}
    </>
  );
}
