// Keys for renaming the main floor (the General Speakers' List), owner, 3 Dec 2026: "Add the
// option in motions to change the main floor's name from GSL to anything."
//
// Two parts:
//   1. The Settings -> Motions row (stg_floor_*).
//   2. `*_floor` twins of the sentences that name the floor inside them. Each has a `{floor}`
//      slot and is used ONLY once a chair has renamed the floor (src/lib/floorName.ts,
//      `floorTranslate`), so the default wording of the original keys stays as it is in every
//      locale. The strings that are the floor's name and nothing else (a tag, a column head,
//      a phase label) need no twin: the chair's name replaces them whole.
//
// Kept in its own file so changes do not collide in translations.ts; spread into every locale
// there and in src/lib/locales/*.ts. Every key exists in all five locales. Copy rules
// (CLAUDE.md section 8): no em dashes, no full stop on a caption.
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsFloorNameOther.ts (Vercel cost, 29 Dec 2026).
export const floorNameTranslations = {
  en: {
    stg_floor_title: 'Main floor',
    stg_floor_hint: 'The name of the main speakers list, as delegates, chairs and the scoreboard show it. Press the name to change it.',
    sb_title_row_speeches_floor: '{gsl} {floor} · {caucus} caucus',
    sb_title_speeches_split_floor: '{gsl} in {floor} · {caucus} in caucus',
    sb_matrix_gsl_title_floor: 'Speeches in {floor}',
    delegate_tip_gsl_request_floor: 'Request to be added to {floor}. Raise your placard when the chair asks.',
    delegate_tip_gsl_not_spoken_floor: "You have not spoken in {floor} yet. This is the most visible way to establish your delegation's position.",
    delegate_tip_gsl_strategic_floor: 'Your {floor} speech should preview the clauses you want to see in the eventual {dr}, so use it strategically.',
    delegate_tip_synthesise_floor: 'Use your next {floor} speech to synthesise the debate and call for consensus behind the {dr} you support.',
    notif_gsl_requests_addition_floor: 'Requests to be added to {floor}',
  },
};
