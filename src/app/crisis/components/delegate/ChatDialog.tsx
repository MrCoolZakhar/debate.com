'use client';
// Gavelling Crisis: the delegate's chat. It is the existing live-room chat (src/components/ChatPanel.tsx),
// mounted the way src/app/delegate/[code]/page.tsx mounts it: the committee of the cabinet's room, the
// delegate's seat name as the identity, embedded, read state per reader, broadcasts merged in, and the
// chat-off cases (Secretariat messages only, or the disabled notice).
//
// The delegate's conversation with the backroom is the second tab here ("Backroom", messages/DelegateBackroom.tsx): ChatPanel
// is the live-room chat and stays untouched, so the backroom thread is a crisis-side tab beside it (owner, 14 Dec 2026).

import ChatPanel from '@/components/ChatPanel';
import ChatDisabledNotice from '@/components/ChatDisabledNotice';
import { SeatArtProvider } from '@/components/SeatFlag';
import { Segmented } from '../../crisisKit';
import DelegateBackroom from '../messages/DelegateBackroom';
import type { useBackroomMessages } from '../messages/useBackroomMessages';
import CrisisDialog from './CrisisDialog';
import type { CrisisRoom } from './useCrisisRoom';

export type ChatTab = 'room' | 'backroom';

/** `box` is the delegate's backroom messages (null when they have no character, then there is only the committee room). */
export default function ChatDialog({ room, box, tab, onTab, onClose }: {
  room: CrisisRoom; box: ReturnType<typeof useBackroomMessages> | null; tab: ChatTab; onTab: (t: ChatTab) => void; onClose: () => void;
}) {
  const { committee, seat } = room;
  const ended = !!committee?.endedAt;
  const roomUnread = room.unread;
  const backroomUnread = box?.unreadTotal ?? 0;
  const showBackroom = !!box && tab === 'backroom';
  return (
    <CrisisDialog title={showBackroom ? 'Backroom' : 'Committee Room'} onClose={onClose} width={860} flush>
      {box && (
        <div className="flex items-center" style={{ padding: '8px 14px', gap: 12, borderBottom: '1px solid rgba(110,30,30,0.1)' }}>
          <Segmented<ChatTab>
            ariaLabel="Chat"
            value={tab}
            onChange={onTab}
            options={[
              { value: 'room', label: roomUnread > 0 ? `Committee room (${roomUnread})` : 'Committee room' },
              { value: 'backroom', label: backroomUnread > 0 ? `Backroom (${backroomUnread})` : 'Backroom' },
            ]}
          />
        </div>
      )}
      {showBackroom && box ? (
        <div className="flex overflow-hidden" style={{ height: 'min(640px, calc(100dvh - 190px))', minHeight: 260 }}>
          <div className="flex flex-col" style={{ flex: 1, minWidth: 0, minHeight: 0 }}><DelegateBackroom box={box} /></div>
        </div>
      ) : (
      <>
      {/* The seats' pictures (the characters' portraits, copied onto the seats) come from the roster, as on the
          live-room pages; without it the chat drew monograms only. */}
      <SeatArtProvider delegates={committee?.delegates}>
      <div className="flex overflow-hidden" style={{ height: box ? 'min(640px, calc(100dvh - 190px))' : 'min(680px, calc(100dvh - 130px))', minHeight: 260 }}>
        {!committee || !seat ? (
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
            readOnly={ended}
            broadcasts={room.broadcasts}
          />
        )}
      </div>
      </SeatArtProvider>
      </>
      )}
    </CrisisDialog>
  );
}
