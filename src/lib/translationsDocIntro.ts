// Keys for document introductions: sponsor notes and stage timer time (Oct 2026, the TY7ZZ3 / Asia WorldMUN fixes), kept in their own
// file so several changes can land without colliding in translations.ts. Spread into
// each locale there; every key must exist in all four locales.
//
// dnotes_*: the Commenter's sponsor notes (src/components/documents/SponsorNotesView.tsx).
// dtime_*:  adding time to an introduction stage (src/components/documents/StageAddTime.tsx).
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsDocIntroOther.ts (Vercel cost, 29 Dec 2026).
export const docIntroTranslations = {
  en: {
    dnotes_take: 'Take notes',
    dnotes_take_title: 'Write a note on each sponsor while this paper is presented',
    dnotes_back: 'Back to documents',
    dnotes_heading: 'Notes on the Sponsors',
    dnotes_hint: 'You edit only your own notes. Other chairs see them and you see theirs.',
    dnotes_field_label: 'Your note on {country}',
    dnotes_placeholder: 'Your note on {country}',
    dnotes_saving: 'Saving',
    dnotes_saved: 'Saved',
    dnotes_failed: 'Not saved',
    dnotes_retry: 'Try again',
    dnotes_page: '{from} to {to} of {total}',
    dnotes_prev: 'Previous sponsors',
    dnotes_next: 'Next sponsors',
    dnotes_show: 'Show {country}',
    dnotes_read_only: 'The session has ended. Notes are read only.',
    dnotes_other_chairs: 'Other chairs',
    dtime_add_title: 'Add time to this stage',
    dtime_30: '+30 s',
    dtime_60: '+1 min',
    dtime_30_title: 'Add 30 seconds',
    dtime_60_title: 'Add 1 minute',
    dtime_custom: 'Custom',
    dtime_custom_label: 'Custom amount',
    dtime_custom_hint: 'Minutes and seconds (1:30) or seconds (90)',
    dtime_custom_add: 'Add',
  },
};
