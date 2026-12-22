---
paths:
  - "src/app/manage/*/{awards,settings}/**"
  - "src/lib/{awards,awardsService,awardsWaiting,sessionAwardsLink}.ts"
  - "src/app/conferences/*/participant/Awards*"
---

# Awards

**Awards** (`src/lib/awards.ts` the config, `src/lib/awardsService.ts` every read and write; nothing else touches `conference_awards`). Set up, reviewed and published in Settings → Awards. `awards_config` without `setUp: true` reads as NOT set up. **Chairs are offered awards only through `awardsOfferedFor(config, conferenceCommitteeId)`** (in a session `useChairAwards` / `resolveChairAwards`; a failed read = not offered). Awards only on conference-linked sessions. `award_type` keys are stable identifiers. Nothing about a nomination is visible to a delegate before publish; never bypass the `conference_awards` RLS. Publishing mints one `gavelling_verified` CV entry per recipient, is idempotent, and sends no email (an owner's call). Awards are not a checklist item or a verification criterion.
