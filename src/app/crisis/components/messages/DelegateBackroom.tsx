'use client';
// Gavelling Crisis: a delegate's one conversation with the backroom, outside any directive (docs/crisis/sql/052). It lives in the
// "Backroom" tab of the delegate's Chat (delegate/ChatDialog.tsx), beside the committee room's chat, and uses the same send path the
// Messages page always had (crisis_send_backroom_message): a "To" picker (the whole backroom, or one person on the crisis team),
// the thread, and a composer. Opening it marks the thread read.

import { useEffect, useState } from 'react';
import GSelect from '@/components/GSelect';
import { backroomContacts, markBackroomRead, sendBackroomMessage, type BackroomContact } from '@/lib/crisis/api';
import { ROLE_LABEL } from '@/lib/crisis/types';
import { CK } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import type { useBackroomMessages } from './useBackroomMessages';
import { Composer, Empty, Thread } from './messageParts';

export default function DelegateBackroom({ box }: { box: ReturnType<typeof useBackroomMessages> }) {
  const { ref, characterId, core } = useCrisis();
  const [contacts, setContacts] = useState<BackroomContact[]>([]);
  const [to, setTo] = useState<string>('all');
  useEffect(() => {
    let off = false;
    backroomContacts(ref).then((c) => { if (!off) setContacts(c); }).catch(() => undefined);
    return () => { off = true; };
  }, [ref]);
  const thread = characterId ? box.threads.find((t) => t.characterId === characterId) ?? null : null;
  const unread = thread?.unread ?? 0;
  const { markLocal } = box;
  // The tab is open on screen: what arrives is read.
  useEffect(() => {
    if (!characterId || unread === 0) return;
    markLocal(characterId);
    markBackroomRead(ref, characterId).catch(() => undefined);
  }, [characterId, unread, ref, markLocal]);
  const ch = characterId ? core.characters.find((c) => c.id === characterId) ?? null : null;
  const contactName = (id: string | null) => contacts.find((c) => c.id === id)?.name ?? core.members.find((m) => m.id === id)?.display_name ?? 'the crisis team';
  const options = [
    { value: 'all', label: 'The whole backroom' },
    ...contacts.map((c) => ({ value: c.id, label: c.name, hint: ROLE_LABEL[c.role] })),
  ];

  if (!characterId) return <Empty text="Messages open once you have a character." />;
  return (
    <div className="flex flex-col" style={{ flex: 1, minHeight: 0, background: CK.card }}>
      <Thread
        messages={thread?.messages ?? []}
        mineSide="delegate"
        emptyText="Write to the crisis team here when you have a question that is not a directive. Directives still go through Send a directive."
        labelFor={(m) => (m.from_staff ? contactName(m.author_member_id) : 'You')}
        toLabel={(m) => (!m.from_staff && m.to_member_id ? `To ${contactName(m.to_member_id)}` : null)}
        avatarFor={(m) => (m.from_staff ? null : { name: ch?.name ?? 'You', src: ch?.picture_url ?? null, color: CK.red })}
      />
      <Composer
        placeholder="Write to the backroom"
        lead={(
          <span className="flex items-center" style={{ gap: 8, fontSize: 13, fontWeight: 700, color: CK.inkSoft }}>
            To
            <GSelect value={to} onChange={setTo} options={options} aria-label="Send to" size="sm" style={{ minWidth: 200 }} />
          </span>
        )}
        onSend={async (body) => {
          const r = await sendBackroomMessage(ref, body, { toMember: to === 'all' ? null : to });
          if (r.ok) void box.reload();
          return r;
        }}
      />
    </div>
  );
}
