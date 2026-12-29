---
paths:
  - "src/app/conferences/new/**"
  - "src/app/drafts/**"
  - "src/lib/{conferenceIntent,conferenceDrafts,publishReadiness,wizardDescription}.ts"
---

# Intent and the Creation Wizard

- **Intent and the wizard.** `src/lib/conferenceIntent.ts` is the only definition of the six options.
- `conferences.intent` keeps three states apart (`'{}'` never asked, `skipped: true`, answered).
- The wizard asks intent before the insert and requires it; a signed-out visitor is never asked for an email: answers stay in the browser (`gavelling-conference-draft-local`) and the last step's buttons read Publish and "List it privately for now" even signed out, and pressing one opens the account pop-up (sign-up first), then that create runs (owner, 23 Nov 2026); it asks the payment METHOD, never a price.
- **Publishing needs the conference's logo** (Peter, 29 Dec 2026, replacing the picture rule of the same day). `hasLogo` in `src/lib/publishReadiness.ts` and the database trigger `ab_publish_needs_logo` are twins: change both. With a logo, the wizard's last button publishes at once; without one, `LogoToPublish` asks for it, says that conferences with random pictures get deleted, and recommends listing it privately for now. Signed out, a chosen logo or picture waits in the tab and goes up once there is an account. The banner is optional: a private conference gets one of five bundled ones to stand in (`/banners/preset-…`; `hasOwnPicture` tells them apart); the wizard does not offer them, Settings, the set-up Page step and the page editor do. The wizard has NO committees step (9 steps: it was step 6 and the biggest drop after step 1). Conferences already public without a logo stay public.
- Committees are added in the launch track's step 2 through the same `CommitteeEditorModal` as the Committees tab (Peter, 17 Dec 2026: reuse the flow that exists); the checkmark still needs one.
- A draft saved before still carries its committees and creates them (draft data `v` 1 is moved one step back on restore past the old step 6).
- The last step is Publish (live at once) or a smaller "List it privately for now" (its `auto_publish_at` cleared, so it stays private until published). Never call a conference a draft on screen: it is "private" (Peter, 29 Dec 2026). Only unfinished wizard answers are a draft.
- Every later Publish (the manage header, the Share step, the Settings switch) opens the same pop-up, `src/components/LogoToPublish.tsx`. Never build a second one.
- **The 3-day clock stays** (Peter, 29 Dec 2026: "Auto publish if everything's in order that we need for publishing"). `auto_publish_at` is stamped on insert; `publish_due_conferences()` (every 15 minutes) publishes only what the Publish button would: a logo, the organiser's real name, a real conference name (`_conference_name_not_real`, shared with the button's trigger), never a test and never one that is over. One that is not ready waits and goes public once it is. "List it privately for now" and any change to `is_public` clear the stamp.
- Drafts belong to an account only by browser token or verified auth email, never a typed email; limits 512 KB, 240 saves per token per 10 minutes, 3 new drafts per email per day, 5 open per email, 500 anonymous per hour.
- The phone tab bar never shows on `/conferences/new`, and the advent calendar never opens by itself there or under `/manage` (Christian, 22 Dec 2026).
- The look (Peter, 23 Dec 2026, drawing A): title only, white cards, three equal picture cards for format and for level, a forest outline on the pick, a gold Next step. Steps, order and what is saved did not change.
