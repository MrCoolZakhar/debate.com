---
paths:
  - "src/app/auth/**"
  - "src/components/auth/**"
  - "src/components/{NameGate,CompleteBasicsGate}.tsx"
  - "src/app/account/profile/**"
  - "src/lib/{conferencePicks,conferenceLabels,deferredQuestionnaire,nameGateEvents,pendingBasics,personName,requireName,basicsGateState}.ts"
---

# Identity and Sign-up

- **Identity.** Sign-up asks nationality and date of birth first (`validateBasics`, `src/lib/pendingBasics.ts`); `CompleteBasicsGate` is the backstop and cannot be dismissed (Sign out is the exit); nationality is prefilled from `/api/geo` (Vercel's IP header, never a third party) and written only on the user's tap.
- A name is a real person's name (Peter, 22 Dec 2026); one-word names are allowed (Christian, 23 Dec 2026): `nameProblem` in `src/lib/personName.ts` and the database's `person_name_problem` are twins, change both.
- The database refuses a bad name on a person's own change (`name_not_a_person`) and refuses applying or publishing without one (`name_required_to_apply`, `name_required_to_publish`, `conference_name_not_real`).
- NameGate forces the change for every name that is refused.
- A person's own name also passes rpc name_allowed (swear words, insults, famous people's names; the list lives only in site_rude_terms and is never copied to the client) through nameAllowed() before it is saved; on account creation the database swaps a refused name for the email's first part instead of failing the sign-up.
- The pop-up's look (Peter, 29 Dec 2026) is `src/components/auth/AuthStage.tsx`: the scene follows what the person is doing (`SceneName`), two layers so the pieces come out of the card, Google first. The pieces are floating previews of real Gavelling screens, never icons (`scripts/auth-previews.py` makes them from the marketing chat's redrawn screens into `public/auth/preview/`; run it again when a screen changes). Three scenes, one at random: chairing (three committee emblem medals, the laptop, the phone), being a delegate, and organising (the number of conferences printed large on the wall, from `/api/site-counts`, cached for an hour). MUNillion has no scene of its own. Applying shows only the conference's banner and logo, nothing floating: pass `conference` to `openAuth`, or put `/conferences/<slug>/apply` in `next`. The lanyard badge appears only on the details step; its photo waits in the tab and is saved by `saveBadgePhoto` once there is an account. `gv-new` is this look, `gv-crisis` the crisis one; `KIT_CSS` serves both and NameGate.
- Keep these steps short on words (Peter, 29 Dec 2026: "occasionally too much text"). No line about being 13 on the form: the Terms say it and `validateBasics` still refuses. Flags here are round. "Which Countries Do You Go To?" is `CountryCircles.tsx`: twenty round flags, the person's own country first, the rest through search.
- Log in / sign up is the pop-up opened by `openAuth`; all four questionnaire steps are required.
- The fourth is required too (the skip of 27 Dec was taken out again before it went live: Peter and Christian, 31 Dec 2026, the step does well); "Skip for now" shows only when the conferences could not be loaded or saved. It is "Pick 3 or more conferences" (Peter, 19 to 20 Dec 2026, replacing the past-conferences MUN CV step): two tabs, Want to go and Been to, of logo circles, each card ONE name with its edition year (`conferenceLabels`, never a renamed row) and ONE line of dates, flag and city, nothing else; listings included with only the gavel mark on the logo; a name we do not list is typed and added with Enter (`conference_pick_custom`).
- One component, `ConferencePickStep`, serves the pop-up (which hides its side photo and widens on this step) and the localhost-only `/auth/pick-preview` (`src/lib/conferencePicks.ts`).
- `conference_picks` and `conference_pick_custom` are written ONLY by `set_my_conference_picks`; the tab gives the kind, a conference that is over is always 'attended', and an 'attended' pick starts a MUN CV entry.
- The offer is `conference_pick_suggestions(countries, search, kind)`: pinned conferences first (`conference_pick_pins`, Harvard WorldMUN for everyone; rows are added by the chat), then the person's own countries, then today's spotlights, then their continents.
- When a 'want' conference opens applications the person gets ONE email (cron `conference-pick-open-emails`, hourly at :40, `queue_conference_pick_open_emails`, which previews by default) and an informational Needs Your Attention row (`pick_open`).
- A pick never creates an application or a draft (Peter, 19 Dec 2026). /admin shows the picks in Data (Conference Picks) and on each person's record.
- Record: `scratch-conference-picks.sql`.
- One questionnaire (Peter, 23 Dec 2026): Google, the emailed link and the emailed code all land on the page the person was going to with `?auth=finish`, and the pop-up asks there. Who is asked is `isNewAccount` in `src/lib/authFinish.ts`: made or confirmed in the last day, no education level yet. `/auth/onboarding` only redirects.
- On competitive MUNillion days they are asked after the game, on the end screen (owner, 15 Dec 2026; game 8 lost 707 new accounts at the questionnaire): the competitive sign-up buttons set `deferQuestionnaire()` (`src/lib/deferredQuestionnaire.ts`, 3 hours, survives the Google redirect), the auth pop-up lands instead of opening the questions while it is set, and the end screen opens `openAuth({ step: 'questions' })`.
- Every gate publishes through `src/lib/basicsGateState.ts` so no two modals stack, and no gate opens on a live session route.
- The sign-in lives in cookies written by `src/lib/authCookies.ts`. A browser that refuses cookies keeps the sign-in in memory for that tab (27 Dec 2026); never read the session cookie directly to decide whether someone is signed in.
