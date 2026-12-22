'use client';
// Gavelling Crisis: the delegate's chat. It is the existing live-room chat (src/components/ChatPanel.tsx),
// mounted the way src/app/delegate/[code]/page.tsx mounts it: the committee of the cabinet's room, the
// delegate's seat name as the identity, embedded, read state per reader, broadcasts merged in, and the
// chat-off cases (Secretariat messages only, or the disabled notice).
//
// The delegate's conversation with the backroom is ONE MORE CONVERSATION in the same list, right under Everyone (owner, round 3,
// 14 Dec 2026: no tab bar): ChatPanel takes it as an optional crisis-only `extraConversations` entry and draws its thread
// (messages/DelegateBackroom.tsx) in the thread pane. Without a room (not open yet, chat off with nothing to read) the Backroom is
// shown on its own.

import ChatPanel, { type ChatExtraConversation } from '@/components/ChatPanel';
import ChatDisabledNotice from '@/components/ChatDisabledNotice';
import { SeatArtProvider } from '@/components/SeatFlag';
import { CHAT } from '@/components/chat/chatTokens';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import DelegateBackroom, { BackroomIcon } from '../messages/DelegateBackroom';
import type { useBackroomMessages } from '../messages/useBackroomMessages';
import { useCharacterLock } from './characterLock';
import CrisisDialog from './CrisisDialog';
import type { CrisisRoom } from './useCrisisRoom';

const BACKROOM_KEY = 'crisis:backroom';

/** `box` is the delegate's backroom messages (null when they have no character, then there is only the committee room). */
export default function ChatDialog({ room, box, openOnBackroom = false, onClose }: {
  /** From a message notification: land on the Backroom conversation. */
  openOnBackroom?: boolean;
  room: CrisisRoom; box: ReturnType<typeof useBackroomMessages> | null; onClose: () => void;
}) {
  const { characterId } = useCrisis();
  // No usable character: the committee room is read only, like every other composer.
  const lock = useCharacterLock();
  const { committee, seat } = room;
  const ended = !!committee?.endedAt;

  const thread = box && characterId ? box.threads.find((x) => x.characterId === characterId) ?? null : null;
  const backroom: ChatExtraConversation | null = box ? {
    key: BACKROOM_KEY,
    title: 'Backroom',
    subtitle: 'The crisis team',
    icon: <BackroomIcon size={46} />,
    unread: box.unreadTotal,
    lastAt: thread ? Date.parse(thread.last.created_at) : null,
    preview: thread ? `${thread.last.from_staff ? '' : 'You: '}${thread.last.body}` : undefined,
    render: ({ onBack }) => <DelegateBackroom box={box} onBack={onBack} />,
  } : null;
  const extras = backroom ? [backroom] : undefined;
  // Open on the Backroom only when it has the news and the committee room has none.
  const initialConversation = backroom && (openOnBackroom || (backroom.unread > 0 && room.unread === 0)) ? BACKROOM_KEY : undefined;

  const readyRoom = !!committee && !!seat;
  const chatOffEmpty = readyRoom && room.chatOff && room.broadcasts.length === 0;
  // The Backroom alone: no room to list it beside.
  const alone = !!box && (!readyRoom || chatOffEmpty);

  return (
    <CrisisDialog title="Chat" onClose={onClose} width={860} flush>
      {/* The seats' pictures (the characters' portraits, copied onto the seats) come from the roster, as on the
          live-room pages; without it the chat drew monograms only. */}
      <SeatArtProvider delegates={committee?.delegates}>
      {/* On a phone the pop-up is the whole screen, so the chat fills it under the 62px header. */}
      <style>{`.crisis-chat-body { height: min(680px, calc(100dvh - 130px)); } @media (max-width: 639px) { .crisis-chat-body { height: calc(100dvh - 62px); } }`}</style>
      <div className="flex overflow-hidden crisis-chat-body" style={{ minHeight: 260 }}>
        {alone && box ? (
          <div className="flex flex-col flex-1 min-w-0 min-h-0" style={{ backgroundColor: CHAT.canvas }}>
            <DelegateBackroom box={box} />
          </div>
        ) : !committee || !seat ? (
          <p style={{ margin: 0, padding: 20, fontSize: 14 }}>{room.reason ?? 'Your committee room opens on the conference days'}</p>
        ) : room.chatOff ? (
          room.broadcasts.length > 0 ? (
            <ChatPanel
              key="secretariat-only"
              committee={committee}
              senderName={seat.country}
              isChair={false}
              embedded
              readOnly
              secretariatOnly
              broadcasts={room.broadcasts}
              readCounts={room.readCounts}
              onReadCountsChange={room.setReadCounts}
              extraConversations={extras}
              initialConversation={initialConversation}
            />
          ) : (
            <ChatDisabledNotice />
          )
        ) : (
          <ChatPanel
            committee={committee}
            senderName={seat.country}
            isChair={false}
            embedded
            readCounts={room.readCounts}
            onReadCountsChange={room.setReadCounts}
            readOnly={ended || !!lock}
            broadcasts={room.broadcasts}
            extraConversations={extras}
            initialConversation={initialConversation}
          />
        )}
      </div>
      </SeatArtProvider>
    </CrisisDialog>
  );
}
