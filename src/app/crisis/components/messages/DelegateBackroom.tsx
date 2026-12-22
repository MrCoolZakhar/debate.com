'use client';
// Gavelling Crisis: a delegate's one conversation with the backroom, outside any directive (docs/crisis/sql/052). It is one more
// conversation in the delegate Chat's list (delegate/ChatDialog.tsx hands it to ChatPanel as an extra conversation, owner round 3,
// 14 Dec 2026), and it is drawn like the other threads there: the same header, bubbles and composer (src/components/chat/*). It uses
// the same send path the Messages page always had (crisis_send_backroom_message): a "To" picker (the whole backroom, or one person on
// the crisis team), the thread and the composer. While it is on screen, what arrives is read.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, Inbox } from 'lucide-react';
import GSelect from '@/components/GSelect';
import ChatComposer from '@/components/chat/ChatComposer';
import { CHAT, GROUP_WINDOW_MS, formatTime } from '@/components/chat/chatTokens';
import { NEU, OUTFIT } from '@/components/neu';
import { useLanguage, useT } from '@/contexts/LanguageContext';
import { notifyErr } from '@/lib/appNotify';
import { backroomContacts, crisisError, markBackroomRead, sendBackroomMessage, type BackroomContact } from '@/lib/crisis/api';
import { ROLE_LABEL } from '@/lib/crisis/types';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import type { useBackroomMessages } from './useBackroomMessages';
import { MAX } from './messageParts';
import { LockedNotice, useCharacterLock } from '../delegate/characterLock';

/** What is typed and not sent, per crisis and character, so opening another chat and coming back keeps it. */
const unsent = new Map<string, string>();

/** The Backroom's round icon, in the chat list (46) and the thread header (40): the crisis red with a gold glyph. */
export function BackroomIcon({ size }: { size: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex items-center justify-center"
      style={{ width: size, height: size, borderRadius: 999, flexShrink: 0, background: 'linear-gradient(135deg, #7A1F22, #A3342F)', color: '#F6E3A1', boxShadow: 'inset 0 0 0 1px rgba(28,20,16,0.08)' }}
    >
      <Inbox size={Math.round(size * 0.46)} strokeWidth={1.8} />
    </span>
  );
}

export default function DelegateBackroom({ box, onBack }: { box: ReturnType<typeof useBackroomMessages>; onBack?: () => void }) {
  const { ref, characterId, core } = useCrisis();
  // No usable character: the conversation is read, nothing is written.
  const lock = useCharacterLock();
  const t = useT();
  const { language } = useLanguage();
  const locale = language === 'en' ? 'en-GB' : language;
  const [contacts, setContacts] = useState<BackroomContact[]>([]);
  const [to, setTo] = useState<string>('all');
  const draftKey = `${ref.id}:${characterId ?? ''}`;
  const [text, setTextState] = useState(() => unsent.get(draftKey) ?? '');
  const setText = (v: string) => { setTextState(v); if (v) unsent.set(draftKey, v); else unsent.delete(draftKey); };
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    backroomContacts(ref).then((c) => { if (!off) setContacts(c); }).catch(() => undefined);
    return () => { off = true; };
  }, [ref]);
  const thread = characterId ? box.threads.find((x) => x.characterId === characterId) ?? null : null;
  const messages = thread?.messages ?? [];
  const unread = thread?.unread ?? 0;
  const { markLocal } = box;
  // The thread is open on screen: what arrives is read.
  useEffect(() => {
    if (!characterId || unread === 0) return;
    markLocal(characterId);
    markBackroomRead(ref, characterId).catch(() => undefined);
  }, [characterId, unread, ref, markLocal]);

  const contactName = (id: string | null) => contacts.find((c) => c.id === id)?.name ?? core.members.find((m) => m.id === id)?.display_name ?? 'the crisis team';
  const options = [
    { value: 'all', label: 'The whole backroom' },
    ...contacts.map((c) => ({ value: c.id, label: c.name, hint: ROLE_LABEL[c.role] })),
  ];

  // The newest message in view, before paint like the other threads.
  const scroller = useRef<HTMLDivElement>(null);
  const count = messages.length;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
  }, [count]);

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    if (body.length > MAX) { setProblem(`Messages are at most ${MAX} characters.`); return; }
    setBusy(true);
    setProblem(null);
    try {
      const r = await sendBackroomMessage(ref, body, { toMember: to === 'all' ? null : to });
      if (r.ok) { setText(''); void box.reload(); }
      else if (r.reason === 'slow_down') setProblem('That is a lot of messages in a few minutes. Wait a moment, then send again. Your text is kept.');
      else if (r.reason === 'too_long') setProblem(`Messages are at most ${MAX} characters.`);
    } catch (e) {
      notifyErr(crisisError(e, 'Could not send the message. Your text is kept, try again.'));
    } finally { setBusy(false); }
  };

  return (
    <div className="relative flex flex-col flex-1 min-h-0 min-w-0">
      {/* Header, as the other threads have it. */}
      <div className="shrink-0 flex items-center gap-2.5 px-3 py-2" style={{ minHeight: 64, background: CHAT.bar, boxShadow: CHAT.barShadow }}>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={t('chat_back')}
            className="shrink-0 inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] hover:bg-[rgba(27,56,40,0.07)] active:scale-[0.96]"
            style={{ width: 40, height: 40, borderRadius: 999, border: 'none', background: 'transparent', color: NEU.forest, cursor: 'pointer', marginInlineStart: -4 }}
          >
            <ChevronLeft size={26} strokeWidth={2.4} aria-hidden className="rtl:-scale-x-100" />
          </button>
        )}
        <BackroomIcon size={40} />
        <div className="min-w-0 flex-1" style={{ paddingInlineStart: onBack ? 0 : 2 }}>
          <h3 className="[overflow-wrap:anywhere]" style={{ margin: 0, fontFamily: OUTFIT, fontWeight: 750, fontSize: 16.5, color: NEU.ink, lineHeight: 1.2 }}>Backroom</h3>
          <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, lineHeight: 1.3 }}>The crisis team</p>
        </div>
      </div>

      {!characterId ? (
        <div className="p-4" style={{ flex: 1 }}>{lock && <LockedNotice lock={lock} compact />}</div>
      ) : (
        <>
          <div ref={scroller} role="log" aria-live="polite" className="relative flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-3" style={{ overscrollBehavior: 'contain' }}>
            {messages.length === 0 && (
              <p className="m-0 px-4 py-10 text-center" style={{ fontFamily: OUTFIT, fontSize: 14, color: NEU.inkSoft }}>
                Write to the crisis team here when you have a question that is not a directive.
              </p>
            )}
            {messages.map((m, i) => {
              const mine = !m.from_staff;
              const prev = messages[i - 1];
              const next = messages[i + 1];
              const sameRun = (a: typeof m | undefined, b: typeof m) => !!a && a.from_staff === b.from_staff && a.author_member_id === b.author_member_id
                && Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) < GROUP_WINDOW_MS;
              const first = !sameRun(prev, m);
              const last = !next || !sameRun(m, next);
              const who = m.from_staff ? contactName(m.author_member_id) : null;
              const toWho = mine && m.to_member_id ? `To ${contactName(m.to_member_id)}` : null;
              return (
                <div key={m.id} className="flex flex-col" style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginTop: first ? 10 : 2 }}>
                  {first && (who || toWho) && (
                    <span className="[overflow-wrap:anywhere]" style={{ margin: '0 6px 3px', fontFamily: OUTFIT, fontSize: 12, fontWeight: 650, color: NEU.inkSoft }}>{who ?? toWho}</span>
                  )}
                  <div
                    style={{
                      maxWidth: 'min(560px, 82%)', padding: '8px 12px 6px', fontFamily: OUTFIT, fontSize: 15, lineHeight: 1.4, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
                      backgroundColor: mine ? CHAT.bubbleOut : CHAT.bubbleIn, color: mine ? '#FFFDF8' : NEU.ink, borderRadius: 18,
                      boxShadow: mine ? 'none' : '0 1px 1px rgba(28,20,16,0.08), 0 0 0 0.5px rgba(28,20,16,0.06)',
                      ...(last ? (mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 }) : null),
                    }}
                  >
                    {m.body}
                    <span style={{ display: 'block', marginTop: 2, textAlign: 'end', fontSize: 11, fontVariantNumeric: 'tabular-nums', opacity: 0.65 }}>{formatTime(m.created_at, locale)}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {lock ? (
            <div className="shrink-0 px-3 py-2" style={{ background: CHAT.bar }}><LockedNotice lock={lock} compact /></div>
          ) : (<>
          <div className="shrink-0 flex items-center gap-2 px-3 pt-2" style={{ background: CHAT.bar, fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: NEU.inkSoft }}>
            To
            <GSelect value={to} onChange={setTo} options={options} aria-label="Send to" size="sm" style={{ minWidth: 200 }} />
          </div>
          <ChatComposer
            value={text}
            onChange={(v) => { setText(v); setProblem(null); }}
            onSend={() => { void send(); }}
            readOnly={false}
            t={t}
            attachError={problem}
            lang={language}
          />
          </>)}
        </>
      )}
    </div>
  );
}
