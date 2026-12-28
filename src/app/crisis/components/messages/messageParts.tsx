'use client';
// Gavelling Crisis: the small pieces of a backroom conversation, shared by the crisis team's Messages page and the delegate's
// "Backroom" tab in their chat: the message thread, the composer and the empty state.

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { MessagesSquare, Send } from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { crisisError, type BackroomMessage } from '@/lib/crisis/api';
import { serverNow } from '@/lib/serverClock';
import { Btn, CK, agoLabel, fieldStyle } from '../../crisisKit';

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

export function Thread({ messages, mineSide, labelFor, toLabel, lead, wash }: {
  messages: BackroomMessage[];
  mineSide: 'staff' | 'delegate';
  /** Whose message it is, or null when the side already says it. */
  labelFor: (m: BackroomMessage) => string | null;
  toLabel: (m: BackroomMessage) => string | null;
  /** Shown over the messages: who this is, while the conversation is young. */
  lead?: ReactNode;
  /** A colour that fades out behind the lead. */
  wash?: string;
}) {
  const end = useRef<HTMLDivElement>(null);
  const count = messages.length;
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [count]);
  if (count === 0 && !lead) return <Empty text="No messages yet." />;
  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', background: wash ? `linear-gradient(180deg, ${wash} 0px, transparent 230px)` : undefined }}>
      <div className="flex flex-col" style={{ minHeight: '100%', boxSizing: 'border-box', maxWidth: 1240, margin: '0 auto', padding: '18px 22px', gap: 14 }}>
        {lead && <div className="grid place-items-center" style={{ flex: '1 0 auto', padding: '6px 0 10px' }}>{lead}</div>}
        {!lead && <span aria-hidden style={{ marginTop: 'auto' }} />}
        {messages.map((m) => {
          const mine = (m.from_staff ? 'staff' : 'delegate') === mineSide;
          const to = toLabel(m);
          const label = labelFor(m);
          return (
            <div key={m.id} className="flex flex-col" style={{ alignItems: mine ? 'flex-end' : 'flex-start', gap: 4 }}>
              <span className="flex items-center" style={{ gap: 7, fontSize: 12, fontWeight: 700, color: CK.muted }}>
                {label && <span style={{ overflowWrap: 'anywhere' }}>{label}</span>}
                {to && <span style={{ color: CK.red, fontWeight: 800 }}>{to}</span>}
                <span style={{ fontWeight: 500 }}>{agoLabel(m.created_at, serverNow())}</span>
              </span>
              <div style={{
                maxWidth: 'min(640px, 84%)', padding: '11px 15px', borderRadius: 18, fontSize: 15.5, lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
                background: mine ? CK.greenBtn : '#F6EBE8', color: mine ? '#FFFFFF' : CK.ink,
                borderBottomRightRadius: mine ? 5 : 18, borderBottomLeftRadius: mine ? 18 : 5,
              }}>
                {m.body}
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
    </div>
  );
}

export function Composer({ placeholder, onSend, lead }: {
  placeholder: string;
  lead?: ReactNode;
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
