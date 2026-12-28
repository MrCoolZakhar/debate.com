---
paths:
  - "src/app/manage/*/live/**"
  - "src/components/liveRooms/**"
  - "src/components/CommitteeEditorModal.tsx"
  - "src/lib/{liveRooms,allocationReveal,conferenceRoomWindow,seatGroupSync,liveSeatRemoval}.ts"
---

# Committee Rooms, Live Rooms and the Allocation Reveal

Two products in one Next.js codebase, one Supabase project (`luruhkwrgisytejswlas`). **Sessions**: anonymous, a 6-char code plus a 4-digit chair password, free forever. **Conferences**: Supabase Auth accounts; the organiser pays nothing, participants pay. They meet at the database: a conference committee mints a live session (`committees.session_origin = 'conference'`, `conference_committees.session_id`); the secretariat watches rooms from `/manage/[slug]/live`. Sessions is the top of the funnel and must stay free, anonymous and account-free. Strategy: `CONFERENCES_PRD.md`, `docs/competitive-mymun.md`.

- **Every committee gets its live room from the database in the same step that creates it** (owner, 10 Nov 2026; creating a room is not starting it: the room waits in pre-session until its chair starts debate).
- Trigger zz_committee_room_on_insert on conference_committees calls _create_committee_room (the same room shape as start_my_chair_session: pre-session, chairJoinSuffix, separateChairCode, session_origin conference, current_speaker, seats, link), for every committee of an organiser conference, from any screen; Gavelling listings get none until a listing is handed to an organiser (trigger zz_listing_rooms).
- Triggers zz_room_seats_ins / zz_room_seats_del / zz_room_seat_renamed on committee_country_slots keep the room's seats in step with the allocations; a removed seat leaves the room only while it is pre-session, unclaimed, absent and was never present or scored (`_room_remove_seat`, crisis part 43: a seat's history stays where it was earned). start_my_chair_session (SECURITY DEFINER, idempotent) stays for the chair's "Start your committee room", which finds the existing room or replaces a RETIRED one (ended and past its reopen window: the conference's last day; scratch-conference-rooms.sql C1); the committee editor's doCreate still calls it after the seats (harmless, it finds the room) and keeps its seat-flag fix-up.
- The client mint `mintConferenceSession` is gone (23 Oct 2026).
- The organiser's "Create session code" buttons are gone (owner, 23 Oct 2026).
- **Never create a room from an effect, a page load, a publish or a cron.** If the shape of a room changes, change _create_committee_room, _room_add_seats and start_my_chair_session together (Supabase work).
- The organiser editor never writes a live room's `settings` blob: the name is a plain column update and the agenda goes through `set_committee_agenda` (AGENTS.md MUST NEVER HAPPEN #12).
- There is no organiser session release date any more (owner, 23 Oct 2026): chairs see their code from 7 days before the start (`chairRoomOpensAt`, `participant/shared.tsx`) and get the chair reminder emails the morning before and the morning of the first day (cron `chair-session-reminders`, unchanged: owner, 23 Oct 2026, dropped the week-before version, C5 in scratch-conference-rooms.sql is NOT to be applied); delegates and advisors see their room from the first day.

**Who uses it.** Chairs on one laptop, optimistic-first; delegates on phones, who never see chair notes, ratings or nominations before publication; advisors on the read-only board `/advisor`; organisers at scale (section permissions are UI-only, `src/lib/organizerPermissions.ts`; only `team` and `financials_readonly` are DB-enforced). Mobile-first for delegates and applicants; the chair page is desktop-first.

- **Live rooms.** `LiveRoomsGate` opens one prompt at a time (organiser > chair > delegate > advisor) from `my_live_rooms()` (re-checked every 3 minutes while the last answer had a room, else every 10 minutes, and on tab focus at most every 3 minutes; window = the conference's days in its time zone, 6 hours early to 6 hours late; delegate session-code reminder emails, cron `delegate-session-reminders`, enabled 25 Oct 2026) (the caller's own rows, never the chair suffix), never on a session route, /join, auth or apply paths, never over another gate.
- A chair enters through `enter_live_chair_room` with no chair code; the database decides Moderator or Commenter at press time.
- The advisor board reads `my_advisor_delegation()` (own society only, never an email or user id).

- **The allocation reveal** (owner, 29 Nov 2026, version B of https://claude.ai/artifact/KdARcr1YH3tQPsYWZYT3Df).
- `AllocationRevealGate` (root layout, last in line) shows a delegate their SENT allocation once ("You Are Spain": the conference's colours and banner, the seat's flag, crest or otter, the committee, the position paper deadline and study guide when they apply, "Open your role page" and Later).
- Unsent allocations never show.
- Read as the caller by `user_id` (`src/lib/allocationReveal.ts`, the same rule as the role page); seen is `mark_items_seen` under `allocation-reveal:<allocation id>` (and `allocation:<id>`, the attention row), compared with `allocation_sent_at`, so a re-sent seat shows again.
- Every way of closing marks it seen; visiting that conference's role page marks it seen.
- Never on the `isLiveRoomsExcludedPath` paths, never over another gate or modal, and a live room wins (the reveal waits for a later visit).
- **Live Status** (Peter, 29 Dec 2026): a committee that has not started has the same full card as a live one, filled with what is known (topic, places, chairs). "Add a committee" is in the bar at the top and as the last card, and opens the real `CommitteeEditorModal`. In a room's pop-up the scoreboard, History and the matrix are ONE tab, "Scores and History".
- Live Status shows the session code (press to copy) and "Watch the room" on every room card, opened or not (Christian, 22 Dec 2026: he joins rooms from there).
- **Live Status reads one function**, `live_wall_state(p_conf, p_log_after)` (23 Dec 2026): it returns everything the page and its pop-ups draw, and after the first read only the new speaking-log lines. The numbers beside the organiser menu come from `manage_menu_counts(p_conf)`. Record: `scratch-manage-summaries.sql`.
