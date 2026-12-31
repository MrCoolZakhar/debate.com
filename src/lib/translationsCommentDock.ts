// Keys for the Commenter comment dock (FeedbackLogPanel) (Oct 2026, the TY7ZZ3 / Asia WorldMUN fixes), kept in their own
// file so several changes can land without colliding in translations.ts. Spread into
// each locale there; every key must exist in all four locales.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsCommentDockOther.ts (Vercel cost, 29 Dec 2026).
export const commentDockTranslations = {
  en: {
    // Under a note the server has not confirmed after two attempts. The text is kept on
    // this device (and in its storage) and sent again by itself.
    fb_note_unsaved: 'Not saved yet. Your note is kept here and will be sent when the connection is back.',
    // POIs in the comment dock (Dec 2026): a tiny control on a speech card that records who
    // raised a point of information. It scores the `poi` source (3 Dec 2026).
    fb_poi: 'POI',
    fb_poi_add: 'Record a point of information',
    fb_poi_pick: 'Who raised it?',
    fb_poi_remove: 'Remove the point of information from {country}',
    fb_poi_failed: 'The point of information was not saved.',
    fb_pick_search: 'Search delegations',
    fb_pick_none: 'No delegation to choose.',
    // Notes on a delegation during an unmoderated caucus (the dock's caucus notes, they appear in History).
    fb_cn_title: 'Unmoderated caucus notes',
    fb_cn_choose: 'Choose a delegation',
    fb_cn_placeholder: 'Write a comment on this delegation',
    fb_cn_save: 'Save note',
    fb_cn_failed: 'Not saved. Try again.',
    fb_cn_retry: 'Try again',
    fb_cn_tag: 'Unmoderated caucus note',
    // Points given from the caucus notes panel (3 Dec 2026): the same manual award / deduction as
    // the scoreboard's Adjust points, written without leaving the dock.
    fb_cn_points_apply: 'Apply points',
    fb_cn_points_done: 'Points saved: {points} for {country}',
    fb_cn_points_failed: 'The points were not saved.',
    // History (HistoryTab): POIs, yields folded into the speech, caucus notes.
    sb_hist_poi: 'POI',
    sb_hist_poi_by: 'Point of information from {country}',
    sb_hist_yielded_to: 'Yielded {time} to',
    sb_hist_yielded_by: '+{time} yielded by',
    sb_hist_yielded_by_plain: 'Yielded by',
    sb_hist_note: 'Note',
  },
};
