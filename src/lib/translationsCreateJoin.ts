// Keys for /create and /join crawlable copy (Oct 2026, the TY7ZZ3 / Asia WorldMUN fixes), kept in their own
// file so several changes can land without colliding in translations.ts. Spread into
// each locale there; every key must exist in all four locales.
//
// The cj_join_* keys are the "How Joining Works" section under the /join card
// (src/app/join/JoinGuide.tsx). The ENGLISH values are also the FAQPage JSON-LD
// of /join (src/app/join/sessionsSchema.ts reads them), so the structured data
// always matches the text on the page. Every answer was checked against the
// code on 6 Oct 2026; change an answer only when the product changes.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsCreateJoinOther.ts (Vercel cost, 29 Dec 2026).
export const createJoinTranslations = {
  en: {
    cj_join_title_lead: 'How Joining',
    cj_join_title_accent: 'Works',
    cj_join_q_account: 'Do I need an account to join?',
    cj_join_a_account: 'No. For a committee room the session code is enough. At a conference, a seat reserved for you asks you to sign in first, so nobody else can take it.',
    cj_join_q_code: 'Where do I find the session code?',
    cj_join_a_code: 'Your chair shares it. It is on the chair\'s screen, usually with a QR code you can scan with your phone.',
    cj_join_q_chair: 'How do chairs join?',
    cj_join_a_chair: 'Choose Chair and enter the 4-digit chair password your organizers or the session creator give you. Chairs assigned to a conference committee join from their account without it.',
    cj_join_q_phone: 'What can delegates do from their phone?',
    cj_join_a_phone: 'See the speakers list and where they are in it, ask to speak, chat with the room, submit working papers and vote when the chair runs the vote on devices.',
    cj_join_q_free: 'Is it free?',
    cj_join_a_free: 'Yes. Running and joining a committee room on Gavelling is free.',
    cj_join_q_lang: 'Which languages can I use?',
    cj_join_a_lang: 'Thirteen: English, Spanish, French, Portuguese, German, Czech, Slovak, Russian, Turkish, Arabic, Chinese, Japanese and Korean. Pick yours from the language menu at the top of this page.',
    cj_join_create_lead: 'Chairing your own committee?',
    cj_join_create_link: 'Create a committee',
    // /create: the inline line when the committee could not be created (replaces an English alert).
    create_failed: 'The committee was not created. Check your connection and try again',
  },
};
