'use client';
// Gavelling Crisis: Messages between delegates and the crisis team, outside any directive (docs/crisis/sql/052).
// Staff: one list on the left (Peter, 28 Dec 2026): the delegates still waiting for a reply first, whatever their cabinet, then everyone
// else under their cabinet, so any delegate can be written to from the list. The open conversation is on the right with a reply box.
// Delegates have no page here: their one thread with the backroom is the Backroom tab of their Chat (delegate/BackroomChat.tsx).

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Eye, Hourglass, Search, UserRound } from 'lucide-react';
import ProfileLink from '@/components/ProfileLink';
import { markBackroomRead, sendBackroomMessage } from '@/lib/crisis/api';
import { serverNow } from '@/lib/serverClock';
import type { Cabinet, Character, Member } from '@/lib/crisis/types';
import { Avatar, Btn, Card, CK, agoLabel, cabinetTint, fieldStyle } from '../../crisisKit';
import { crisisBase, useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { CharacterName } from '../character/CharacterProfileHost';
import { delegateLabel } from '../character/delegateName';
import { useBackroomMessages, type BackroomThread } from './useBackroomMessages';
import PageActions, { useActionsInBar } from '../PageBar';
import DelegateChatsViewer from './DelegateChatsViewer';
import { Composer, Empty, Thread, useNarrowScreen } from './messageParts';

export default function MessagesPage() {
  const v = useCrisis();
  if (v.staff) return <StaffMessages />;
  // A delegate's conversation with the backroom lives in their Chat (the Backroom tab), not on a page of its own (owner, 14 Dec 2026).
  return v.role === 'chair' ? <ChairMessages /> : <GoHome />;
}

/** The old delegate Messages address: the conversation is now the Backroom tab of the delegate's Chat on the home page. */
function GoHome() {
  const { ref } = useCrisis();
  const router = useRouter();
  useEffect(() => { router.replace(`${crisisBase(ref)}?chat=backroom`); }, [router, ref]);
  return null;
}

// ─────────── A chair ───────────

/** Chairs have no thread of their own: they reach the backroom through the note on a directive. */
function ChairMessages() {
  const { ref } = useCrisis();
  const router = useRouter();
  return (
    <div style={{ fontFamily: CK.font, paddingTop: 8 }}>
      <Card>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: CK.inkSoft }}>
          Chairs reach the backroom through the note on a directive. Open a directive and write your note there.
        </p>
        <div style={{ marginTop: 12 }}><Btn tone="green" size="sm" onClick={() => router.push(crisisBase(ref))}>Back to Front Room</Btn></div>
      </Card>
    </div>
  );
}

// ─────────── The crisis team ───────────

function StaffMessages() {
  // The view-only reader of delegates' chats with each other (DelegateChatsViewer) replaces the page while it is open.
  const [delegateChats, setDelegateChats] = useState(false);
  if (delegateChats) return <DelegateChatsViewer onBack={() => setDelegateChats(false)} />;
  return <StaffInbox onDelegateChats={() => setDelegateChats(true)} />;
}

function StaffInbox({ onDelegateChats }: { onDelegateChats: () => void }) {
  const { ref, core, memberId } = useCrisis();
  const box = useBackroomMessages(ref, { enabled: true, staff: true, memberId });
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const picked = params.get('c');
  const charById = useMemo(() => new Map(core.characters.map((c) => [c.id, c])), [core.characters]);
  const cabById = useMemo(() => new Map(core.cabinets.map((c) => [c.id, c])), [core.cabinets]);
  const memberName = useCallback((id: string | null) => (id ? core.members.find((m) => m.id === id)?.display_name ?? 'Crisis team' : 'Crisis team'), [core.members]);

  const [find, setFind] = useState('');
  const threadOf = useMemo(() => new Map(box.threads.map((t) => [t.characterId, t])), [box.threads]);
  // Who plays each character, for the names under the conversation and the search.
  const players = useMemo(() => {
    const m = new Map<string, Member[]>();
    for (const x of core.members) if (x.role === 'delegate' && x.character_id) m.set(x.character_id, [...(m.get(x.character_id) ?? []), x]);
    return m;
  }, [core.members]);

  // Waiting = the last word is the delegate's, the same rule the dashboards use. Whoever has waited longest is first,
  // so opening a conversation never moves it.
  const waiting = useMemo(() => box.threads.filter((t) => !t.last.from_staff)
    .sort((a, b) => (waitingSince(a) < waitingSince(b) ? -1 : 1)), [box.threads]);
  // Everyone else under their cabinet: conversations first (newest first), then the delegates nobody has written to yet, by name.
  const groups = useMemo(() => {
    const skip = new Set(waiting.map((t) => t.characterId));
    const ids = [...new Set([...box.threads.map((t) => t.characterId), ...players.keys()])].filter((id) => !skip.has(id) && charById.has(id));
    const rank = (a: string, b: string) => {
      const x = threadOf.get(a)?.last.created_at ?? ''; const y = threadOf.get(b)?.last.created_at ?? '';
      return x === y ? (charById.get(a)?.name ?? '').localeCompare(charById.get(b)?.name ?? '') : x < y ? 1 : -1;
    };
    const none: { cab: Cabinet | null; ids: string[] } = { cab: null, ids: ids.filter((id) => !cabById.has(charById.get(id)?.cabinet_id ?? '')).sort(rank) };
    return [...core.cabinets.map((cab) => ({ cab: cab as Cabinet | null, ids: ids.filter((id) => charById.get(id)?.cabinet_id === cab.id).sort(rank) })), none];
  }, [waiting, box.threads, players, charById, cabById, core.cabinets, threadOf]);

  const q = find.trim().toLowerCase();
  const matches = (id: string) => {
    if (!q) return true;
    const c = charById.get(id);
    return [c?.name, c?.title, c?.cabinet_id ? cabById.get(c.cabinet_id)?.name : null, ...(players.get(id) ?? []).map((m) => m.display_name)].some((x) => x?.toLowerCase().includes(q));
  };
  const shownWaiting = waiting.filter((t) => matches(t.characterId));
  const shownGroups = groups.map((g) => ({ ...g, ids: g.ids.filter(matches) })).filter((g) => g.ids.length > 0);

  // The first thread is picked once: a new message in another thread must not switch the page and wipe a reply being typed.
  const [auto, setAuto] = useState<string | null>(null);
  const first = waiting[0]?.characterId ?? box.threads[0]?.characterId ?? null;
  if (!auto && first) setAuto(first);
  // On a phone the list and the conversation take turns, so nothing opens (or counts as read) until it is picked.
  const narrow = useNarrowScreen();
  const open = picked ?? (narrow ? null : auto);
  const thread = box.threads.find((t) => t.characterId === open) ?? null;
  const select = (id: string) => router.replace(`${pathname}?c=${id}`, { scroll: false });

  const inBar = useActionsInBar();
  const unreadOpen = thread?.unread ?? 0;
  const { markLocal } = box;
  useEffect(() => {
    if (!open || unreadOpen === 0) return;
    markLocal(open);
    markBackroomRead(ref, open).catch(() => undefined);
  }, [open, unreadOpen, ref, markLocal]);

  const ch = open ? charById.get(open) ?? null : null;
  const color = (c: Character | null | undefined) => (c?.cabinet_id ? cabById.get(c.cabinet_id)?.color ?? CK.red : CK.red);
  const cab = ch?.cabinet_id ? cabById.get(ch.cabinet_id) ?? null : null;
  const messages = thread?.messages ?? [];
  const who = open ? (players.get(open) ?? []) : [];
  const role = [ch?.title, cab?.name].filter(Boolean).join(' · ');
  const playerNames = (size: number) => who.map((m) => {
    const label = delegateLabel(m, ch);
    return label && (
      <ProfileLink key={m.id} userId={m.user_id} name={label} newTab>
        <span className="inline-flex items-center" style={{ gap: 5, fontSize: size, fontWeight: 700, color: CK.forest, overflowWrap: 'anywhere' }}><UserRound size={size + 1} strokeWidth={1.7} aria-hidden style={{ flex: 'none' }} />{label}</span>
      </ProfileLink>
    );
  });
  // Who on the crisis team wrote last: "You", or a colleague's first name.
  const staffName = (t: BackroomThread | undefined) => (!t?.last.from_staff ? null : t.last.author_member_id === memberId ? 'You' : memberName(t.last.author_member_id).split(' ')[0]);
  const row = (id: string) => (
    <ThreadRow key={id} t={threadOf.get(id)} by={staffName(threadOf.get(id))} ch={charById.get(id)} color={color(charById.get(id))} active={id === open} onClick={() => select(id)} />
  );
  // A conversation that has only just begun opens on the character's big picture instead of an empty sheet.
  const young = !narrow && messages.length < 4;

  return (
    <div style={{ fontFamily: CK.font, paddingTop: 8 }}>
      <div className={picked ? 'hidden md:block' : undefined}>
        <PageActions>
          <Btn tone="ghost" size="sm" onClick={onDelegateChats} icon={<Eye size={14} strokeWidth={1.6} />}>Delegate chats</Btn>
        </PageActions>
      </div>
      <div className="grid gap-3.5 md:grid-cols-[minmax(270px,352px)_minmax(0,1fr)] min-[106rem]:grid-cols-[430px_minmax(0,1fr)]">
        <Card className={`h-[calc(100dvh-230px)] ${inBar ? 'md:h-[calc(100dvh-90px)]' : 'md:h-[calc(100dvh-170px)]'} flex-col ${picked ? 'hidden md:flex' : 'flex'}`} style={{ padding: 0, minHeight: 320, overflow: 'hidden' }}>
          <div style={{ flex: 'none', padding: '12px 12px 8px', position: 'relative' }}>
            <Search size={17} strokeWidth={1.7} aria-hidden style={{ position: 'absolute', left: 25, top: 26, color: CK.red, pointerEvents: 'none' }} />
            <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a delegate" aria-label="Find a delegate" autoComplete="off" style={{ ...fieldStyle, paddingLeft: 38, height: 44 }} />
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 12px 12px' }}>
            {!box.loaded ? <Skeleton /> : (
              <>
                {shownWaiting.length > 0 && (
                  <Section icon={<Hourglass size={18} strokeWidth={1.7} aria-hidden style={{ color: CK.red, flex: 'none' }} />} title="Waiting for a Reply" n={shownWaiting.length}>
                    {shownWaiting.map((t) => row(t.characterId))}
                  </Section>
                )}
                {shownGroups.map((g) => (
                  <Section key={g.cab?.id ?? 'none'} title={g.cab?.name ?? 'No Cabinet'} icon={g.cab ? <Avatar name={g.cab.short_name || g.cab.name} src={g.cab.logo_url} size={26} color={g.cab.color} /> : null}>
                    {g.ids.map(row)}
                  </Section>
                ))}
                {shownWaiting.length === 0 && shownGroups.length === 0 && (
                  <p style={{ margin: 0, padding: '10px 4px', fontSize: 14, color: CK.inkSoft }}>{q ? 'Nobody matches that.' : 'No delegates play a character yet.'}</p>
                )}
              </>
            )}
          </div>
        </Card>
        <Card className={`h-[calc(100dvh-140px)] ${inBar ? 'md:h-[calc(100dvh-90px)]' : 'md:h-[calc(100dvh-170px)]'} flex-col ${picked ? 'flex' : 'hidden md:flex'}`} style={{ padding: 0, minHeight: 320, overflow: 'hidden' }}>
          {!open ? (
            <Empty text="Pick a delegate to read or write." />
          ) : (
            <>
              {!young && (
                <div className="flex items-center" style={{ gap: 12, padding: narrow ? '10px 12px' : '11px 20px', background: cabinetTint(color(ch), 0.13), borderBottom: `3px solid ${color(ch)}`, flex: 'none' }}>
                  <button type="button" onClick={() => router.replace(pathname, { scroll: false })} aria-label="Back to all conversations" className="md:hidden grid place-items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ width: 40, height: 44, margin: '0 -4px 0 -8px', flex: 'none', border: 0, borderRadius: 10, background: 'transparent', color: CK.ink, cursor: 'pointer' }}>
                    <ArrowLeft size={21} strokeWidth={1.7} aria-hidden />
                  </button>
                  <Avatar name={ch?.name ?? '?'} src={ch?.picture_url} size={narrow ? 50 : 76} color={color(ch)} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <h2 style={{ margin: 0, fontSize: narrow ? 16 : 21, lineHeight: 1.2, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{ch ? <CharacterName id={ch.id} name={ch.name} /> : 'A delegate'}</h2>
                    {role && <p style={{ margin: '2px 0 0', fontSize: 13, fontWeight: 500, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{role}</p>}
                    {narrow && <span className="flex flex-wrap" style={{ gap: '0 10px' }}>{playerNames(12.5)}</span>}
                  </div>
                  {!narrow && <span className="flex flex-col items-end" style={{ gap: 3, maxWidth: '36%' }}>{playerNames(13.5)}</span>}
                </div>
              )}
              <Thread
                messages={messages}
                mineSide="staff"
                labelFor={(m) => (m.from_staff ? memberName(m.author_member_id) : null)}
                toLabel={(m) => (!m.from_staff && m.to_member_id ? (m.to_member_id === memberId ? 'To you' : `To ${memberName(m.to_member_id)}`) : null)}
                wash={young ? cabinetTint(color(ch), 0.13) : undefined}
                lead={young ? (
                  <div className="flex flex-col items-center" style={{ gap: 9, textAlign: 'center' }}>
                    <span style={{ position: 'relative', lineHeight: 0 }}>
                      <Avatar name={ch?.name ?? '?'} src={ch?.picture_url} size={132} color={color(ch)} style={{ boxShadow: '0 0 0 4px #fff, 0 8px 22px rgba(27,56,40,0.2)' }} />
                      {cab && <Avatar name={cab.short_name || cab.name} src={cab.logo_url} size={44} color={cab.color} style={{ position: 'absolute', right: -6, bottom: -2, boxShadow: '0 0 0 3px #fff' }} />}
                    </span>
                    <div>
                      <h2 style={{ margin: 0, fontSize: 25, lineHeight: 1.2, fontWeight: 800, letterSpacing: '-0.01em', color: CK.ink, overflowWrap: 'anywhere' }}>{ch ? <CharacterName id={ch.id} name={ch.name} /> : 'A delegate'}</h2>
                      {role && <p style={{ margin: '3px 0 0', fontSize: 15, fontWeight: 500, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{role}</p>}
                    </div>
                    <span className="flex flex-wrap justify-center" style={{ gap: '2px 14px' }}>{playerNames(13.5)}</span>
                    {messages.length === 0 && <p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>No messages yet.</p>}
                  </div>
                ) : undefined}
              />
              <Composer
                key={open}
                placeholder={`Write to ${ch?.name ?? 'the delegate'}`}
                onSend={async (body) => {
                  const r = await sendBackroomMessage(ref, body, { character: open });
                  if (r.ok) void box.reload();
                  return r;
                }}
              />
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

/** When the delegate's oldest message without an answer was sent. */
function waitingSince(t: BackroomThread): string {
  let at = t.last.created_at;
  for (let i = t.messages.length - 1; i >= 0 && !t.messages[i].from_staff; i--) at = t.messages[i].created_at;
  return at;
}

/** A part of the list. Its heading stays in sight while its rows scroll under it. */
function Section({ icon, title, n, children }: { icon: ReactNode; title: string; n?: number; children: ReactNode }) {
  return (
    <section aria-label={title} style={{ marginBottom: 10 }}>
      <h2 className="flex items-center" style={{ position: 'sticky', top: 0, zIndex: 2, margin: 0, gap: 8, padding: '7px 4px', background: CK.card, fontSize: 14.5, lineHeight: 1.2, fontWeight: 800, color: CK.ink }}>
        {icon}<span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{title}</span>
        {n !== undefined && <b style={{ fontSize: 21, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.red }}>{n}</b>}
      </h2>
      <div className="flex flex-col" style={{ gap: 3 }}>{children}</div>
    </section>
  );
}

function ThreadRow({ t, by, ch, color, active, onClick }: { t: BackroomThread | undefined; by: string | null; ch: Character | undefined; color: string; active: boolean; onClick: () => void }) {
  const unread = !active && !!t && t.unread > 0;
  const soft = active ? 'rgba(255,232,214,0.94)' : unread ? CK.ink : CK.inkSoft;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active || undefined}
      className={`flex items-center w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] ${active || unread ? '' : 'hover:bg-[rgba(142,36,36,0.055)]'}`}
      style={{ gap: 12, padding: t ? '8px 11px' : '5px 11px', border: 0, borderRadius: 16, cursor: 'pointer', fontFamily: CK.font, background: active ? CK.redGrad : unread ? '#F3CFC8' : undefined, color: active ? '#FFF4E6' : CK.ink }}
    >
      <span className="grid place-items-center" style={{ width: 48, flex: 'none' }}><Avatar name={ch?.name ?? '?'} src={ch?.picture_url} size={t ? 48 : 40} color={color} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="flex items-baseline" style={{ gap: 6 }}>
          <b style={{ fontSize: 14.5, fontWeight: 800, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{ch?.name ?? 'A delegate'}</b>
          {t?.toMe && <span style={{ fontSize: 11.5, fontWeight: 800, color: active ? CK.gold : CK.red, flex: 'none' }}>To you</span>}
          {t && <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 600, color: active ? 'rgba(255,232,214,0.9)' : CK.muted, flex: 'none' }}>{agoLabel(t.last.created_at, serverNow())}</span>}
        </span>
        {t ? (
          <span className="flex items-center" style={{ gap: 8, marginTop: 2 }}>
            <span style={{ flex: 1, minWidth: 0, display: '-webkit-box', WebkitLineClamp: unread || active || !t.last.from_staff ? 2 : 1, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontSize: 13.5, lineHeight: 1.38, color: soft, fontWeight: unread ? 600 : 400, overflowWrap: 'anywhere' }}>
              {by ? `${by}: ` : ''}{t.last.body}
            </span>
            {unread && <b aria-label={`${t.unread} new`} style={{ flex: 'none', fontSize: 20, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.red }}>{t.unread}</b>}
          </span>
        ) : ch?.title && <span style={{ display: 'block', fontSize: 12.5, lineHeight: 1.3, color: soft, overflowWrap: 'anywhere' }}>{ch.title}</span>}
      </span>
    </button>
  );
}

// ─────────── Shared pieces ───────────

function Skeleton() {
  return (
    <div style={{ padding: 6 }}>
      {[0, 1, 2, 3].map((i) => <div key={i} style={{ height: 52, borderRadius: 12, background: CK.well, marginBottom: 8 }} />)}
    </div>
  );
}
