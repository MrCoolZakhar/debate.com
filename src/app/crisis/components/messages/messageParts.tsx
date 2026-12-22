'use client';
// Gavelling Crisis: the small pieces of a backroom conversation, shared by the crisis team's Messages page and the delegate's
// "Backroom" tab in their chat: the message thread, the composer and the empty state.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MessagesSquare, Send } from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { crisisError, type BackroomMessage } from '@/lib/crisis/api';
import { serverNow } from '@/lib/serverClock';
import { Avatar, Btn, CK, agoLabel, fieldStyle } from '../../crisisKit';

export const MAX = 2000;

const NARROW = '(max-width: 767px)';
const watchNarrow = (cb: () => void) => {
  const m = window.matchMedia(NARROW);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};

/** A phone: the list and the open conversation do not fit side by side, so a page shows one of them at a time. */
export function useNarrowScreen(): boolean {
  return useSyncExternalStore(watchNarrow, () => window.matchMedia(NARROW).matches, () => false);
}

export function Thread({ messages, mineSide, labelFor, toLabel, avatarFor, emptyText }: {
  messages: BackroomMessage[];
  mineSide: 'staff' | 'delegate';
  labelFor: (m: BackroomMessage) => string;
  toLabel: (m: BackroomMessage) => string | null;
  avatarFor: (m: BackroomMessage) => { name: string; src: string | null; color: string } | null;
  emptyText?: string;
}) {
  const end = useRef<HTMLDivElement>(null);
  const count = messages.length;
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [count]);
  if (count === 0) return <Empty text={emptyText ?? 'No messages yet.'} />;
  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 16px' }}>
      {messages.map((m) => {
        const mine = (m.from_staff ? 'staff' : 'delegate') === mineSide;
        const av = avatarFor(m);
        const to = toLabel(m);
        return (
          <div key={m.id} className="flex" style={{ justifyContent: mine ? 'flex-end' : 'flex-start', gap: 8, marginBottom: 10 }}>
            {!mine && av && <Avatar name={av.name} src={av.src} size={28} color={av.color} style={{ marginTop: 18 }} />}
            <div style={{ maxWidth: 'min(560px, 82%)' }}>
              <span className="flex items-center" style={{ gap: 6, justifyContent: mine ? 'flex-end' : 'flex-start', fontSize: 11.5, fontWeight: 700, color: CK.muted, marginBottom: 3 }}>
                <span style={{ overflowWrap: 'anywhere' }}>{labelFor(m)}</span>
                {to && <span style={{ color: CK.red, fontWeight: 800 }}>{to}</span>}
                <span style={{ fontWeight: 500 }}>{agoLabel(m.created_at, serverNow())}</span>
              </span>
              <div style={{
                padding: '9px 13px', borderRadius: 14, fontSize: 14, lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
                background: mine ? CK.forest : CK.well, color: mine ? '#FFFFFF' : CK.ink,
                borderTopRightRadius: mine ? 4 : 14, borderTopLeftRadius: mine ? 14 : 4,
              }}>
                {m.body}
              </div>
            </div>
          </div>
        );
      })}
      <div ref={end} />
    </div>
  );
}

export function Composer({ placeholder, onSend, lead }: {
  placeholder: string;
  lead?: React.ReactNode;
  onSend: (body: string) => Promise<{ ok: true; id: string } | { ok: false; reason: 'empty' | 'too_long' | 'slow_down'; limit?: number }>;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const body = text.trim();
  const send = async () => {
    if (!body || busy || body.length > MAX) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await onSend(body);
      if (r.ok) setText('');
      else if (r.reason === 'slow_down') setProblem('That is a lot of messages in a few minutes. Wait a moment, then send again. Your text is kept.');
      else if (r.reason === 'too_long') setProblem(`Messages are at most ${MAX} characters.`);
    } catch (e) {
      notifyErr(crisisError(e, 'Could not send the message. Your text is kept, try again.'));
    } finally { setBusy(false); }
  };
  return (
    <div style={{ flex: 'none', borderTop: `1px solid ${CK.hair}`, padding: 12 }}>
      {lead && <div style={{ marginBottom: 8 }}>{lead}</div>}
      <div className="flex items-end" style={{ gap: 8 }}>
        <textarea
          value={text}
          onChange={(e) => { setText(e.target.value); setProblem(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
          placeholder={placeholder}
          aria-label="Message"
          maxLength={MAX}
          rows={2}
          style={{ ...fieldStyle, resize: 'none', minHeight: 48, maxHeight: 160 }}
        />
        <Btn tone="green" onClick={() => void send()} disabled={!body || busy} icon={<Send size={15} strokeWidth={1.6} />}>Send</Btn>
      </div>
      {problem && <p style={{ margin: '6px 0 0', fontSize: 13, color: CK.danger }}>{problem}</p>}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="grid place-items-center" style={{ flex: 1, padding: 24, textAlign: 'center' }}>
      <div style={{ maxWidth: 360 }}>
        <MessagesSquare size={28} strokeWidth={1.4} style={{ color: CK.muted, margin: '0 auto 8px' }} aria-hidden />
        <p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>{text}</p>
      </div>
    </div>
  );
}
