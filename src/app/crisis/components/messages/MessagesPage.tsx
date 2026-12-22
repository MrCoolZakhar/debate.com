'use client';
// Gavelling Crisis: Messages between delegates and the crisis team, outside any directive (docs/crisis/sql/052).
// Staff: every delegate's thread on the left (newest first, unread marked, "To you" when a delegate wrote to them by
// name), the open thread on the right with a reply box; "Write to a delegate" starts a thread. Delegates have no page here:
// their one thread with the backroom is the Backroom tab of their Chat (delegate/BackroomChat.tsx, DelegateBackroom.tsx).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HoverHint } from '@/components/HoverHint';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Eye } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { markBackroomRead, sendBackroomMessage } from '@/lib/crisis/api';
import { serverNow } from '@/lib/serverClock';
import type { Character } from '@/lib/crisis/types';
import { Avatar, Btn, Card, CK, agoLabel } from '../../crisisKit';
import { crisisBase, useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { useBackroomMessages, type BackroomThread } from './useBackroomMessages';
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

function Heading({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between flex-wrap" style={{ gap: '10px 16px', margin: '4px 0 14px' }}>
      <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{title}</h1>
      {right}
    </div>
  );
}

// ─────────── A chair ───────────

/** Chairs have no thread of their own: they reach the backroom through the note on a directive. */
function ChairMessages() {
  const { ref } = useCrisis();
  const router = useRouter();
  return (
    <div style={{ fontFamily: CK.font }}>
      <Heading title="Messages" />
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

  // The first thread is picked once: a new message in another thread must not switch the page and wipe a reply being typed.
  const [auto, setAuto] = useState<string | null>(null);
  const first = box.threads[0]?.characterId ?? null;
  if (!auto && first) setAuto(first);
  // On a phone the list and the conversation take turns, so nothing opens (or counts as read) until it is picked.
  const narrow = useNarrowScreen();
  const open = picked ?? (narrow ? null : auto);
  const thread = box.threads.find((t) => t.characterId === open) ?? null;
  const select = (id: string) => router.replace(`${pathname}?c=${id}`, { scroll: false });

  // Characters a delegate plays, for "Write to a delegate".
  const writable = useMemo(() => {
    const played = new Set(core.members.filter((m) => m.role === 'delegate' && m.character_id).map((m) => m.character_id as string));
    return core.characters.filter((c) => played.has(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  }, [core.members, core.characters]);

  const unreadOpen = thread?.unread ?? 0;
  const { markLocal } = box;
  useEffect(() => {
    if (!open || unreadOpen === 0) return;
    markLocal(open);
    markBackroomRead(ref, open).catch(() => undefined);
  }, [open, unreadOpen, ref, markLocal]);

  const ch = open ? charById.get(open) ?? null : null;
  const color = (c: Character | null | undefined) => (c?.cabinet_id ? cabById.get(c.cabinet_id)?.color ?? CK.red : CK.red);

  return (
    <div style={{ fontFamily: CK.font }}>
      <div className={picked ? 'hidden md:block' : undefined}>
      <Heading
        title="Messages"
        right={(
          <span className="flex items-center flex-wrap" style={{ gap: 8 }}>
          <Btn tone="ghost" size="sm" onClick={onDelegateChats} icon={<Eye size={14} strokeWidth={1.6} />}>Delegate chats</Btn>
          <GSelect
            value=""
            onChange={(id) => select(id)}
            options={writable.map((c) => ({ value: c.id, label: c.name, hint: c.cabinet_id ? cabById.get(c.cabinet_id)?.name : undefined }))}
            placeholder="Write to a delegate"
            aria-label="Write to a delegate"
            searchable
            style={{ minWidth: 220 }}
            align="end"
          />
          </span>
        )}
      />
      </div>
      <div className="grid gap-3.5 md:grid-cols-[minmax(260px,340px)_1fr]">
        <Card className={`h-[calc(100dvh-230px)] md:h-[calc(100dvh-170px)] ${picked ? 'hidden md:block' : ''}`} style={{ padding: 8, minHeight: 320, overflowY: 'auto' }}>
          {!box.loaded ? (
            <Skeleton />
          ) : box.threads.length === 0 ? (
            <p style={{ margin: 0, padding: 14, fontSize: 14, color: CK.inkSoft }}>No messages yet. When a delegate writes to the backroom, it shows here.</p>
          ) : box.threads.map((t) => (
            <ThreadRow key={t.characterId} t={t} ch={charById.get(t.characterId)} color={color(charById.get(t.characterId))} active={t.characterId === open} onClick={() => select(t.characterId)} />
          ))}
        </Card>
        <Card className={`h-[calc(100dvh-140px)] md:h-[calc(100dvh-170px)] flex-col ${picked ? 'flex' : 'hidden md:flex'}`} style={{ padding: 0, minHeight: 320, overflow: 'hidden' }}>
          {!open ? (
            <Empty text="Pick a conversation, or write to a delegate." />
          ) : (
            <>
              <div className="flex items-center" style={{ gap: 10, padding: '12px 16px', borderBottom: `1px solid ${CK.hair}`, flex: 'none' }}>
                <button type="button" onClick={() => router.replace(pathname, { scroll: false })} aria-label="Back to all conversations" className="md:hidden grid place-items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ width: 40, height: 40, margin: '-2px -4px -2px -10px', flex: 'none', border: 0, borderRadius: 10, background: 'transparent', color: CK.forest, cursor: 'pointer' }}>
                  <ArrowLeft size={20} strokeWidth={1.5} aria-hidden />
                </button>
                <Avatar name={ch?.name ?? '?'} src={ch?.picture_url} size={36} color={color(ch)} />
                <div style={{ minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 15, color: CK.ink, overflowWrap: 'anywhere' }}>{ch?.name ?? 'A delegate'}</b>
                  <span style={{ display: 'block', fontSize: 12, color: CK.muted, overflowWrap: 'anywhere' }}>
                    {[ch?.title, ch?.cabinet_id ? cabById.get(ch.cabinet_id)?.name : null].filter(Boolean).join(' · ')}
                  </span>
                </div>
              </div>
              <Thread
                messages={thread?.messages ?? []}
                mineSide="staff"
                labelFor={(m) => (m.from_staff ? memberName(m.author_member_id) : ch?.name ?? 'Delegate')}
                toLabel={(m) => (!m.from_staff && m.to_member_id ? (m.to_member_id === memberId ? 'To you' : `To ${memberName(m.to_member_id)}`) : null)}
                avatarFor={(m) => (m.from_staff ? null : { name: ch?.name ?? '?', src: ch?.picture_url ?? null, color: color(ch) })}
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

function ThreadRow({ t, ch, color, active, onClick }: { t: BackroomThread; ch: Character | undefined; color: string; active: boolean; onClick: () => void }) {
  const unread = t.unread > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-start w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
      style={{ gap: 10, padding: '10px 10px', border: 0, borderRadius: 12, cursor: 'pointer', fontFamily: CK.font, background: active ? CK.well : 'transparent', marginBottom: 2 }}
    >
      <Avatar name={ch?.name ?? '?'} src={ch?.picture_url} size={38} color={color} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="flex items-center" style={{ gap: 6 }}>
          <b style={{ fontSize: 14, fontWeight: unread ? 800 : 700, color: CK.ink, overflowWrap: 'anywhere' }}>{ch?.name ?? 'A delegate'}</b>
          {t.toMe && <span style={{ fontSize: 11, fontWeight: 800, color: CK.red, flex: 'none' }}>To you</span>}
          <span style={{ marginLeft: 'auto', fontSize: 11.5, color: CK.muted, flex: 'none' }}>{agoLabel(t.last.created_at, serverNow())}</span>
        </span>
        <span className="flex items-center" style={{ gap: 6, marginTop: 2 }}>
          <span style={{ flex: 1, minWidth: 0, display: 'flex' }}>
            <HoverHint text={t.last.body}>
              <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontSize: 13, color: unread ? CK.ink : CK.inkSoft, fontWeight: unread ? 600 : 400, overflowWrap: 'anywhere', textAlign: 'left' }}>
                {t.last.from_staff ? 'You: ' : ''}{t.last.body}
              </span>
            </HoverHint>
          </span>
          {unread && (
            <span aria-label={`${t.unread} unread`} style={{ flex: 'none', minWidth: 20, height: 20, borderRadius: 10, padding: '0 6px', background: CK.red, color: '#FFF4E6', fontSize: 11.5, fontWeight: 800, display: 'grid', placeItems: 'center' }}>{t.unread}</span>
          )}
        </span>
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
