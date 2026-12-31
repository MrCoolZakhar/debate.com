// Keys for the Faculty Advisor tool (24 Sep 2026), kept in their own file so
// several changes can land without colliding in translations.ts. Spread into
// each locale there; every key must exist in all four locales.
//
// This file: the join page's way onto the advisor board (/advisor?add=CODE). The
// single-room view (/advisor/[code]) and its keys were removed on 24 Sep 2026; that
// route now redirects to the board.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsAdvisorRoomOther.ts (Vercel cost, 29 Dec 2026).
export const advisorRoomTranslations = {
  en: {
    join_advisor_follow_title: 'Follow as an advisor',
    join_advisor_follow_body: 'Read only. Adds this room to your advisor board.',
    join_advisor_follow_btn: 'Follow on my board',
  },
} as const;
