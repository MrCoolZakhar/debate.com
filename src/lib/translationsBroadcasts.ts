// Keys for organiser broadcasts shown in the chat, as messages from the Secretariat in the
// Everyone conversation (owner, 11 Oct 2026: "the announcement should now live in the
// everyone chat as a message from secretariat. make sure images also come through!").
//
// Read by src/components/chat/SecretariatMessage.tsx (the bubble), src/components/ChatPanel.tsx
// (the sender label, the list preview, the read-only bar when chat is off) and
// src/components/chat/ChatThread.tsx (the photo viewer's caption). Kept in its own file so
// several changes can land without colliding in translations.ts; spread into each locale
// there. Every key must exist in all five locales.
//
// Press releases (bc_press*, 12 Oct 2026) are the same messages signed "Press · <outlet>"
// (scratch-press.sql, src/lib/press.ts).
//
// srp_press_note (23 Oct 2026): the "Your room is live" line for a reporter, whose entry opens
// the Press Desk (src/lib/liveRooms.ts isPressSeat).
//
// bc_admins* (30 Oct 2026): messages Gavelling's admins send from /admin to any room,
// signed "Gavelling Admins" (session_broadcasts.source = 'admin').
//
// Copy rules (CLAUDE.md §8): no em dashes, no full stop on a title or a one-line caption.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsBroadcastsOther.ts (Vercel cost, 29 Dec 2026).
export const broadcastsTranslations = {
  en: {
    bc_admins: 'Gavelling Admins',
    bc_admins_title: 'Message from Gavelling Admins',
    bc_admins_image: 'Image from Gavelling Admins',
    bc_secretariat: 'Secretariat',
    bc_pause: 'Asks the dais to suspend debate',
    bc_end: 'Asks the dais to end debate',
    bc_at: 'At {time}',
    bc_on_ack: 'When a chair acknowledges it',
    bc_image: 'Image from the Secretariat',
    bc_read_only: 'Only the Secretariat can post here',
    bc_chat_off: 'Chat is off for this committee. Messages from the Secretariat still arrive here',
    bc_press: 'Press',
    bc_press_from: 'Press · {name}',
    bc_press_image: 'Image from the press',
    srp_press_note: 'Your Press Desk is open: follow every room and send press releases',
  },
};
