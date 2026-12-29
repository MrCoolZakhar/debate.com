// The chair console redesign (owner, Nov 2026, canvas R5): the Moderator tag and gavel menu on
// the session code button, the Commenter's Take over capsule, the Add a seat pop-out, the
// Roll Call pop-up, its click-to-cycle status slider and the collapsed rail's quorum readout.
// Read by the components under src/components/chairConsole/, RollCallPanel and SidebarFlagRail.
// Spread into every locale in translations.ts and src/lib/locales/*.ts; every key exists in
// all five.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsChairConsoleOther.ts (Vercel cost, 29 Dec 2026).
export const chairConsoleTranslations = {
  en: {
    cc_remove_seat: 'Remove {country}',
    cc_is_moderating: 'is moderating',
    cc_is_offline: 'is offline',
    cc_take_over: 'Take over',
    cc_rc_cycle_hint: 'Click a slider to move it on: Absent, Present, Present and voting, then back to Absent.',
    cc_status_button: '{country}: {status}. Press to move it on',
    cc_moderator_tag: 'Moderator',
    cc_gavel_menu: 'The gavel',
    cc_you_hold: 'You hold the gavel',
    cc_you_hold_sub: 'You run the floor on this device',
    cc_hand_to: 'Hand the gavel to',
    cc_switch_commenter: 'Switch to Commenter',
    cc_no_other_chairs: 'No other chair has joined yet',
    cc_elsewhere: 'Open on your other device',
    cc_add_seat_title: 'Add a Seat',
    cc_add_seat_observer: 'Shift + Enter adds an observer',
    cc_rc_close: 'Close',
    cc_quorum_compact: '{present} present, 2/3 is {two}, majority {maj}',
    cc_unsaved_restored_title: "Changes sent again",
    cc_unsaved_restored_body: "What you did before the reload had not been saved yet. It is being sent now.",
    cc_unsaved_lost_title: "Some changes were not saved",
    cc_unsaved_lost_gavel: "{name} took the gavel while this device was offline, so what you did offline was not sent.",
    cc_unsaved_lost_device: "This room is now run from another device, so what you did offline here was not sent.",
    cc_takeover_confirm: "Their unsent changes will be lost",
    cc_takeover_anyway: "Take over anyway",
    cc_chair_reconnecting: "The chair is reconnecting. The room may be a moment behind.",
    cc_chair_reconnecting_short: "Chair reconnecting",
  },
};
