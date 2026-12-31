// Keys for scoreboard manual adjustments (Oct 2026, the TY7ZZ3 / Asia WorldMUN fixes), kept in their own
// file so several changes can land without colliding in translations.ts. Spread into
// each locale there; every key must exist in all four locales.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsScoreAdjustOther.ts (Vercel cost, 29 Dec 2026).
export const scoreAdjustTranslations = {
  en: {
    // The session loaders' accessible name (delegate and voting pages).
    session_loading_label: 'Loading',
    // Settings → People: a double delegation's two phones, each removable on its own.
    stg_kick_device: 'Device {n}',
    stg_kick_one_aria: 'Remove {name} from {country}',
    stg_kick_one_title: 'Remove {name} from {country}?',
    stg_kick_one_body: 'This device leaves the room now and cannot take this seat again for 10 minutes. The other person on {country} stays in. Their roll call status does not change.',
    // A manual award or deduction with its author: "{action}" is sb_hist_award /
    // sb_hist_deduct ("points awarded"), "{name}" the chair's name.
    sb_adjust_by: '{action} by {name}',
    // Deleting a paper that was voted on (or whose ballot started): the confirm says what goes with it.
    documents_delete_confirm_voted: 'Delete this paper? Its vote record and the points it earned go with it.',
  },
};
