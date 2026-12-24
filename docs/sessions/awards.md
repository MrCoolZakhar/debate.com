<!-- Full current rules for this area (moved from AGENTS.md on 22 Dec 2026). Short version: .claude/rules/live-sessions.md. Older history: docs/history/. -->

## FEATURE: AWARDS (conference-linked sessions only)

- Awards are a CONFERENCE feature; the live session only signposts them. Set-up, review and publish live in Manage → Settings → Awards (CLAUDE.md §5). Vocabulary and config: `src/lib/awards.ts`; every read and write: `src/lib/awardsService.ts`. Nothing else may touch `conference_awards`.
- `conferences.awards_config` carries `setUp`, `sameForAll` and `perCommittee`; `getAwardsConfig` reports `enabled` only when `setUp === true`, so `{}` reads as NOT set up.
- **The chair gate is `awardsOfferedFor(config, conferenceCommitteeId)` and nothing else**: the chair's `AwardsCard`, and in a session `useChairAwards` / `resolveChairAwards` (`src/lib/sessionAwardsLink.ts`, an anon read cached 5 min; a failed lookup is "not offered") for the ScoreboardPanel link, the End View card, the top-bar CTA and Settings → Awards. Never add a chair award affordance that does not pass it. Published awards are read by status and never gated.
- Lifecycle: `nominated` (chair) → `approved` (`approve_committee_awards`) → `published` (`publish_conference_awards`), stamps on `conference_committees.awards_submitted_at / awards_approved_at / awards_return_note`, `conferences.awards_published_at`. Publishing mints one `gavelling_verified` `mun_cv_entries` row per recipient per conference, idempotently. It writes no points: points are retired.
- **Nominations are secret until publish.** RLS on `conference_awards` exposes unpublished rows only to the committee's chairs and the organising team. Never add a read path around it.
- `award_type` keys are stable identifiers; labels are presentation.
- `suggestCandidates` names up to three delegations for ONE award, each with its reason (Peter, 23 Dec 2026): the placements on the score, a speaking award on speaking time, a named quality on that rating category, papers and motions on their counts. It only shows them: a suggestion is never saved until the chair presses it.
- `committee_awards_locked()` (approved or published) stops chair writes; the UI mirrors it with `chairCanEdit(slateState(...))`; the DB is the truth.
- The database enforces no award-type gate today; `scratch-awards-setup.sql` is an unapplied draft.
