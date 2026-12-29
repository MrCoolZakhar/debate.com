// Keys for the Faculty Advisor tool (24 Sep 2026), kept in their own file so
// several changes can land without colliding in translations.ts. Spread into
// each locale there; every key must exist in all four locales.
//
// advconf_live_*: the "Your room is live" pop-up and the profile menu's Live now
// entry for a faculty advisor: ONE entry per conference, linking to /advisor.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsAdvisorConfOther.ts (Vercel cost, 29 Dec 2026).
export const advisorConfTranslations = {
  en: {
    advconf_live_title: '{name}, follow your delegation.',
    advconf_live_title_anon: 'Follow your delegation.',
    advconf_live_open: 'Follow your delegation',
    advconf_live_students_label: 'of your students in live rooms',
    advconf_live_rooms_label: 'committees live',
    advconf_live_note: 'Where every student is in the speaking queue, on one screen.',
    advconf_live_students_one: '1 student live',
    advconf_live_students_many: '{n} students live',
    advconf_live_rooms_one: '1 committee live',
    advconf_live_rooms_many: '{n} committees live',
  },
} as const;
