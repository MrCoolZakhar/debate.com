<!-- Full current rules for this area (moved from CLAUDE.md on 22 Dec 2026). Older history: docs/conferences/ and docs/history/. -->

# Switches and Pending Work

## Switches

Database `store_flags` (read from the database 22 Dec 2026; check it live before relying on a value):

| Flag | Gates | State |
|---|---|---|
| `email_cap_enforced` | the bulk email allowance blocks sends | on |
| `organizer_import_charged` | 1 conference credit per imported charged-role row | off (flip with `IMPORTS_PAID_LAUNCH`) |
| `leader_import_charged` | 1 leader credit per imported delegate | off (flip with `LEADER_IMPORTS_PAID_LAUNCH`) |
| `docs_extra` | extra documents, ask-back, reminders | on |
| `email_attachments` | files on builder emails | on |
| `job_board_live` | the job board | on |
| `job_auto_listings` | automatic chair listings | off |
| `launch_track_keys` | the launch track's checklist keys | on (23 Dec 2026, with the production push; no checkmark was lost) |
| `listings_live` | Gavelling listings go public when they meet the bar | on (21 Oct 2026, owner) |
| `fin_refund_outcome` | refund outcomes | on |
| `fin_checkout_vouchers` | discount codes at /pay checkout | on |
| `fin_link_required` | payment setup must be complete before paying | on |
| the other `fin_*` flags, `aid_pool_leaders` | the merged Financials rules | on |

Client constants:

| Constant | File | Value |
|---|---|---|
| `IMPORTS_PAID_LAUNCH` | `manage/[slug]/import/importQuote.ts` | false |
| `LEADER_IMPORTS_PAID_LAUNCH` | `manage/[slug]/import/importQuote.ts` | false |
| `COMMS_TOUR_LIVE` | `manage/[slug]/communications/page.tsx` | false |
| `GENERATE_INVOICES_READY` | `manage/[slug]/financials/dashboardKit.tsx` | true |
| `OFFLINE_RESILIENCE` | `src/lib/offlineResilience.ts` | true (the kill switch) |
| `DELEGATIONS_V2_DB` | `conferences/[slug]/participant/delegation/v2.ts` and `manage/[slug]/applications/delegations/v2.ts` | true (part 1 live since 20 Oct 2026: sections 1 to 14 applied through a chat, 15 and 16 from Claude Code with Peter's one-off approval, migration `delegations_part1_short_invites_and_member_details`) |
| `DELEGATIONS_MONEY_DB` | the same two `v2.ts` files | true (20 Oct 2026: Christian's chat shipped `delegation_remove_member` and `organiser_set_member_role`, which also does delegate <-> head delegate for organisers; contract in his project doc `peter-delegation-functions-live.md`) |
| `DELEGATION_ALLOCATION_EMAIL_DB` | `src/lib/emailEvents.ts` | true (25 Oct 2026: Communications lists Delegation allocations; opt-in per conference, a missing template row is off, the server sends only with an enabled row) |
| `REFUND_WORDS_EDITABLE` | `financials/receipts/DocumentEditor.tsx` | true |

## Pending

- `scratch-launch-track.sql`: APPLIED 17 Dec 2026 (Peter, migration `launch_track_keys_and_draft_reminders`) behind the switch `store_flags.launch_track_keys` (ON since 23 Dec 2026). `conference_setup_status` returns the launch track's keys (page, committees, applications, share, financials, chairs, tour; share done = `conferences.shared_at`, verified or a self-submitted application; tour = Communications and Store visited) and the checkmark needs them; checked in a rolled-back transaction: none of the 125 verified conferences loses its mark. `shared_at` and `launch_skipped` are written only by `mark_organiser_visit` ('share', 'tour', 'skip:<key>'). **Flip the switch with the production push of the launch track**, never before (production's old dashboard reads the old keys).
- `scratch-advent-calendar.sql`: APPLIED 1 Dec 2026 (migration `advent_calendar_2026`, Peter's one-off go from Claude Code). The advent calendar's draw, grants and caps (`advent_my_days`, `advent_open_day`, `advent_set_gavel_name`); `?advent_preview=1` shows a draw that grants nothing. Rules: `docs/conferences/advent-calendar.md`.
- `scratch-advisor-push.sql` + `supabase-functions/advisor-push/index.ts`: not applied, not deployed. Web push for the faculty advisor board (owner, 23 Oct 2026); the client control stays hidden until `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is set on Vercel. Steps, secrets and the one-advisor test: `docs/sessions/advisor-push.md`. Chat's Supabase work.
- `scratch-awards-setup.sql`: an unapplied draft enforcing the awards gate in the chair INSERT policy and `submit_committee_awards`. Owners decide.
- `scratch-tbd-public.sql`: the commented UPDATE publishing existing never-published TBD conferences. Owners' call, not run.
- `scratch-study-guides-storage.sql`: APPLIED 20 Oct 2026 by Christian's chat (study-guide uploads, overwrites, deletes and listing are organiser-only). Every reader of the `study-guides` and `position-papers` buckets now uses signed links (`src/lib/studyGuideFiles.ts`, `src/lib/positionPapers.ts`; emails link `/files/study-guide/<id>`, which signs on open after sign-in). The study-guide storage read rule from `scratch-private-buckets.sql` (`_url_path_decode`, `sg_object_readable`, policy "Study guides: readers of a readable guide": whoever can read the guide's row may sign its file) is APPLIED 3 Nov 2026 (migration `study_guides_storage_read_rule`, Peter's one-off approval; before it no delegate or chair could open a guide). Its last line, setting both buckets private, is NOT applied: send that to Christian's chat. Never store or render a raw public URL from these buckets.
- `scratch-session-block-seats.sql`: APPLIED 20 Oct 2026 by Christian's chat (a delegation's open seat no longer reserves its country in the live room; seat swaps clear both seats before filling them).
- `scratch-delegations-part1-people-and-seats.sql`: APPLIED (20 Oct 2026), kept as the record of what is live; both `DELEGATIONS_V2_DB` and `DELEGATIONS_MONEY_DB` are on. Everything in `docs/conferences/delegations-requests-for-christian.md` is live (his chat, 20 Oct), including `paid_cents_in_currency` / `other_currencies` in `my_pay_overview` totals (the leader Financials card uses them; /pay itself is Christian's to switch). `scratch-delegations-rebuild.sql` is the superseded single draft; never apply it.
- `scratch-conference-review-criteria.sql`: not applied. Adds `conference_reviews.criteria jsonb` (committees and debate, chairs, organisation, social events, value for money, 1 to 5) and stops reviews before a conference's last day; then flip `REVIEW_CRITERIA_DB` (`src/components/reviews/`). Owners' chat.
- `scratch-admin-live-rooms.sql`: part 1 (admin broadcasts) superseded and APPLIED 30 Oct 2026 as migration `admin_broadcasts_any_room` (owner): platform admins message ANY room from /admin with `source = 'admin'`, signed "Gavelling Admins" in chat and on the cards; `ADMIN_STANDALONE_BROADCAST_DB` is on. Parts 2 (attendance timeline for admins) and 3 (`creator_country` in `committee_analytics`) are not applied. Owners' chat.
- `scratch-committee-position-papers.sql`: not applied. Seated delegates read submitted papers of their own committee; then flip `COMMITTEE_PAPERS_DB` (`participant/delegation/committee/`). Owners' chat.
- `scratch-allocation-email-buffer.sql`: not applied. A 3-minute buffer before the allocation email (a re-assign cancels it, sent is marked when it leaves) and the database fixes so an unsent allocation is hidden from the delegate everywhere; then flip `ALLOCATION_EMAIL_BUFFER_DB` (`src/lib/allocationEmail.ts`). Owners' chat.
- `scratch-chair-reminder-redesign.sql`: APPLIED 28 Oct 2026 (chair reminders with product screens). `scratch-worldmun-campaign.sql`: the WorldMUN campaign, started 28 Oct 2026; campaigns can now target `conference-nonapplicants` / `-18` with `audience_conference_id`.
- `scratch-delegation-allocation-email.sql`: APPLIED 23 Oct 2026 (Peter's request), opt-in per conference: only a conference with an ENABLED `delegation_allocations` template row emails its leaders, 15 quiet minutes after its open seats change (cron `delegation-allocation-notices`, every 5 minutes); enabled for WorldMUN only. Section C (hide seats until notified) not applied. Client flag `DELEGATION_ALLOCATION_EMAIL_DB` flipped 25 Oct 2026: Communications lists the email; a missing row reads OFF (the event is not in `ESSENTIAL_DEFAULT_ON_EVENTS`) and switching it on writes the enabled row, which is how a conference opts in.
- `scratch-committee-roster-avatars.sql`: not applied. `my_committee_roster` returns `avatar_url`; then read it in `participant/delegation/committee/committeeSlots.ts`.
- Cron `paid-announcements`: not scheduled; nothing reaches recipients until it is. Schedule after the first approval in /admin (commented in `scratch-paid-announcements.sql`). Owners.
- Cron `conference-draft-reminders` (`queue_conference_draft_reminders(false, 40)`, every 30 minutes): SCHEDULED 17 Dec 2026 (Peter). Only drafts created from 10 Dec 2026 that got past step 1 (no backlog: 483 old drafts would have been emailed).
- The email burst alarm goes to petizakhar@gmail.com; moving it to the team inbox needs SQL (the chat's Supabase work).
- Referral codes: the database objects remain unshown; removing them is the chat's Supabase work. The old "step 6" ownership check is moot.
- `www.gavelling.com` must 308 to `https://gavelling.com` at the Vercel domain level with a valid certificate (Peter or Christian).

**Parked on purpose, do not delete:** `src/components/store/SalePopupGate.tsx`, the Store sale pop-up, mounted nowhere until the next sale (put it back in the root layout then).

- **The new welcome goes to half of the new people** (`email_design_switches.share` = 50, Peter, 28 Dec 2026). It starts when `welcome` is switched on. Two weeks and seven days later read `select * from welcome_test()`: people, applied, started an application, per design. Then set `share` to 100 or switch it off.
- **Three organiser emails drawn, not built** (28 Dec 2026): published, one week before, the day before (numbers 19 to 21 on the emails page). After Peter's yes: senders with their own switches, `gv_mail_card` with the `board` centrepiece applied from `scratch-email-card.sql`, `public/email/brand/share-2026-12.jpg` on the site, then `monday` and `catchup` on.
- **New email designs, table `email_design_switches`** (28 Dec 2026). ON: `code`, `first_application`, `chair_today`, `team_invite`, `week`, `after`. OFF: `site_pictures`, `welcome`, `chair_tomorrow`, `chair_invite` until `https://gavelling.com/email/brand/face-peter-2026-12.jpg` answers 200, then switch on all four together. OFF: `first_payment` until Christian agrees. OFF: `monday` and `catchup` until Peter has approved three organiser emails that the old series still carries (page published, one week before, the day before); the day `monday` goes on, switch off crons `organiser-setup-nudges` and `checkmark-emails`. Turn one on: `update email_design_switches set is_on = true, changed_at = now() where key = '...'`.
- Crons `allocation-notices` and `allocation-release`: written, tested and OFF (23 Dec 2026), waiting for Peter to read the emails (`.claude/rules/email.md`).
- `scratch-email-reach.sql`: APPLIED 23 Dec 2026 (Peter's yes), migration `email_reach_unsubscribe_scope_and_delivery_events`. The newsletter half of unsubscribe starts only when the site from `6a56f39e` is in production: until then `/unsubscribe` still sends 'all'. The 442 people cut off before it stay off (Peter, 23 Dec 2026: "leave them off").
- Edge function `event-emails` v5 (chair and team wording): in git, NOT deployed (v4 live on 28 Dec 2026). The site and the pictures it waited for are live. The SEO & EMAILS chat owns it.
- Resend webhook for bounces and spam reports: the route exists and answers 503 until `RESEND_WEBHOOK_SECRET` is in Vercel.
- `scratch-import-one-step.sql`: a draft for Christian, not applied. All the money items from Peter's audit answers: `docs/handovers/2026-12-23-christian-money-items.md`.
- The chair console redraws whole every second; a four-step plan is in the 23 Dec 2026 commit message. Not started.

**Dead code to delete:** the `BrandLogo` fallback, `src/app/_archive/*` (the conferences map in it went on 23 Dec 2026).

- **Cron `public-page-refresh`: ON since 23 Dec 2026, 16:18 New York** (production `29ebd738`): `send_public_page_refreshes()` every 10 seconds, so an organiser's save refreshes the public page on its own. To stop it: `select cron.unschedule('public-page-refresh')`. The daily timer stays as the safety net.

- **Advent gifts 23 and 24**: ON since 23 Dec 2026 (Peter), rows `mun_wordle` and `crisis_launch` in `advent_special_doors`.

## Round 4 redesign (22 Dec 2026), in production since 23 Dec 2026 (`8189a1ce`)
- Waiting for Peter's vote: the open roles page (three drawings, page "Open roles" of https://claude.ai/artifact/EmtkBNZBxcg9p4iJTXCuFV). `/jobs` keeps its look until then.
- Share pictures made 23 Dec 2026: `public/og/gavelling.jpg` (homepage and every page without its own), `public/og/explore.jpg`, `public/games/munillion-og.jpg?v=2`.
- The default email texts no longer say "seat" (23 Dec 2026). The error sentences inside `delegation_request_move`, `respond_delegation_move_request` and `delegation_assign_seat` still do: Christian's delegation code.
- `check:indexability` still lists three known, older leftovers: two public CVs that no longer exist linked from old conference pages, and one blog link to `/conferences/organise` that redirects.
- **Conference page, three drawings (23 Dec 2026)** were not chosen: Peter said "build none" the same day. The page keeps its look. https://claude.ai/artifact/EmtkBNZBxcg9p4iJTXCuFV#page-r6
- `check:indexability` also lists `/conferences/onyxmun2026/awards`: no other page links to it.
- `public/ambassador-photos/*.png`: 14 of the old PNG copies stay because profiles store them as profile pictures (`profiles.avatar_url`, 23 Dec 2026). Before deleting any file in `public/`, search the picture columns in the database too, not only the code.

## Production is behind feature (28 Dec 2026)
- The release of 23 Dec (`fb96344c`) is ONE commit, so `git log --cherry-pick` lists commits that already shipped. Compare the two trees instead: `git diff production feature`.
- Christian said yes to the new Explore (Peter passed it on, 28 Dec 2026). Pushed 31 Dec 2026 with the whole branch, on Peter's word (`3c326bf2`). `/jobs` and `/conferences/explore` are now permanent redirects, which browsers remember: fix forward, never roll back.

## Publishing needs a logo (29 Dec 2026)
- The database rule is ON: trigger `ab_publish_needs_logo` on `conferences` refuses turning an organiser conference public without `logo_url`. Conferences that were already public keep their page. The screens that ask for the logo (`LogoToPublish`) went live on 31 Dec 2026.
- 33 spam or unfinished conferences were taken off the lists the same day; nothing was deleted.
- The new sign-up pop-up (`src/components/auth/AuthStage.tsx`) went live on 31 Dec 2026. The crisis pop-up keeps its own side.

## Applying: the Experience step (29 Dec 2026)
- Never properly reviewed with Peter. He asked to keep it as it is and work on it later: put two or three clickable versions next to today's screen before changing anything (`ConferenceApplyClient.tsx`, `renderStepExperience` and `renderStepMunExperience`).
