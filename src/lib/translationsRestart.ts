// Keys for restarting a committee that ended (owner, 7 Oct 2026: "when someone ends debate,
// going onto the same session within 24 hours, it still allows them back in to restart it.
// This happened in some committees where they accidentally ended it").
//
// Read by the chair End View (src/app/chair/[code]/page.tsx, SessionEndedContent) and the
// rejoin prompt (src/components/liveRooms/LiveRoomsDialog.tsx). Kept in its own file so
// several changes can land without colliding in translations.ts; spread into each locale
// there. Every key must exist in all four locales.
//
// Copy rules (CLAUDE.md §8): buttons in sentence case, no em dashes, no full stop on a
// button or a one-line caption, and say what happens next.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsRestartOther.ts (Vercel cost, 29 Dec 2026).
export const restartTranslations = {
  en: {
    // The End View's restart control, shown only inside the 24 h window.
    session_restart_btn: 'Restart the session',
    // Asked before it is written: an accidental restart is also an accident.
    session_restart_ask: 'Restart this committee? It goes back to roll call and the record is kept',
    session_restart_yes: 'Restart it',
    session_restart_no: 'Keep it closed',
    session_restart_failed: 'Could not restart the session. The change did not reach the server. Check your connection and press Restart the session again.',
    // The rejoin card, when the room it offers is one that ended but can still be restarted.
    srp_rejoin_ended_note: 'This committee was ended. Opening it gives you the restart button.',
  },
};
