---
paths:
  - "src/app/{ambassadors,about}/**"
  - "src/lib/ambassadorProgram.ts"
---

# Ambassador Applications and the Sponsor List

**The sponsor list** (owner, 20 Oct 2026). Every organiser of a verified conference gets the Google Sheet of 300+ MUN sponsors once, by email (`queue_sponsor_list_emails('verified', false)`, `conference_setup_nudges` cadence `sponsors` variant 70, one per address; first send 20 Oct 2026 to 122 people, then cron `sponsor-list-emails` hourly at :25 for new checkmarks). The teaser mode (variant 71, for unverified organisers) exists but was NOT sent: owner, 20 Oct 2026, the list goes only to verified conferences. The function previews by default and `p_test_to` sends one test. Record: `scratch-sponsor-list-and-auto-publish.sql`.

**Ambassador applications** (gift 12; moved from door 15 on 11 Dec 2026): /ambassadors/apply, a four-step flow built like a conference application; ambassador_program_applications through submit_ambassador_application (all answers required, the MUN CV is snapshotted, one per person per round, updates allowed while open, closes 16 Jan 2027 00:00 UTC); reviewed in /admin, Ambassador Applications; a pinned card on the Job Board and Explore while open (`AmbassadorJobCard.tsx`), with 21 ambassadors' photos from `public/ambassador-photos/small`: take out anyone who leaves the programme. The older ambassador_applications table is the retired /api/ambassador form.
