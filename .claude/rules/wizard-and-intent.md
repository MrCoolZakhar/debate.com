---
paths:
  - "src/app/conferences/new/**"
  - "src/app/drafts/**"
  - "src/lib/{conferenceIntent,conferenceDrafts,publishReadiness,wizardDescription}.ts"
---

# Intent and the Creation Wizard

- **Intent and the wizard.** `src/lib/conferenceIntent.ts` is the only definition of the six options.
- `conferences.intent` keeps three states apart (`'{}'` never asked, `skipped: true`, answered).
- The wizard asks intent before the insert and requires it; a signed-out visitor is never asked for an email: answers stay in the browser (`gavelling-conference-draft-local`) and the last step's buttons read Publish and Save as draft even signed out, and pressing one opens the account pop-up (sign-up first), then that create runs (owner, 23 Nov 2026); it asks the payment METHOD, never a price.
- A conference needs only a banner to be created (Peter, 4 Dec 2026, replacing the 22 Nov 2026 rule of a logo, a banner and a committee): a random bundled preset banner is picked until the organiser chooses one (every organiser conference without a banner got one on 22 Nov, record `scratch-publish-needs-logo-banner-committee.sql`); the logo is optional; the wizard has NO committees step (9 steps: it was step 6 and the biggest drop after step 1, 54 drafts stopped there against 100 finished, and 54 of 56 one-committee conferences never added a second).
- Committees are added in the launch track's step 2 through the same `CommitteeEditorModal` as the Committees tab (Peter, 17 Dec 2026: reuse the flow that exists); the checkmark still needs one.
- A draft saved before still carries its committees and creates them (draft data `v` 1 is moved one step back on restore past the old step 6).
- The last step is Publish (live at once) or a smaller Save as draft (private, its `auto_publish_at` cleared, so it stays private until published).
- Every later Publish (the manage header, the Settings switch) needs the same banner (`src/lib/publishReadiness.ts`).
- The old 3-day clock (`auto_publish_at` stamped on insert, `publish_due_conferences()` every 15 minutes, logo required) now only matters for conferences created before; any change to `is_public` clears the stamp.
- Drafts belong to an account only by browser token or verified auth email, never a typed email; limits 512 KB, 240 saves per token per 10 minutes, 3 new drafts per email per day, 5 open per email, 500 anonymous per hour.
- The phone tab bar never shows on `/conferences/new`, and the advent calendar never opens by itself there or under `/manage` (Christian, 22 Dec 2026).
- The look (Peter, 23 Dec 2026, drawing A): title only, white cards, three equal picture cards for format and for level, a forest outline on the pick, a gold Next step. Steps, order and what is saved did not change.
