# A private demo of Gavelling Crisis for every visitor (plan, 14 Dec 2026)

Status: plan only. Nothing built, no SQL applied. The SQL below is for the chat's Supabase work (CLAUDE.md: database objects are never changed from a Claude Code run); its record would be `docs/crisis/sql/068_demo_sandboxes.sql`.

Owner's ask: "the demo crisis will be available to everybody, but it's going to be more local, meaning if they do one change, then it can still arrive locally, but other people won't see it ... make sure that it always gets updated."

## Recommendation (5 lines)

1. Build **B-lite: one private server copy ("sandbox") of the Cuban Missile Crisis per visitor**, made by one RPC in about 50 ms (about 270 rows, 150 KB), reused while the master has not changed, deleted after 24 hours unused.
2. Every role, write, ping, trigger, fog of war and notification then works unchanged, because the sandbox is an ordinary crisis that only its owner can enter ("Try it as" mints tokens for the sandbox's people only).
3. "Always updated": the master gets a version number bumped by any write to it; a visitor whose sandbox is older gets a fresh copy on the next entry (and a "newer demo ready" banner inside).
4. Do NOT build A (client-local overlay): 72 RPCs, ~30 tables read straight from 30 files, 150 database functions and 91 triggers of logic and visibility rules would have to be rewritten in JS and kept in step forever.
5. Entry point: **`https://gavelling.com/crisis/demo`** (optionally `?as=director|backroom|delegate|chair|press`). Signed-out access is technically easy (a browser secret owns the sandbox) but reverses Part 49's "you need an account"; owner decides.

## What exists today (measured 14 Dec 2026, read-only)

- The shared demo: crisis `a752264b-2a6f-4719-b71d-992a2d6423c4` (`gavelling-test-mun-2027` / `jcc`, kind joint, `crises.is_demo = true`).
  - `crisis_demo_try_as(p_crisis)`: any signed-in account gets the demo's people (not on an account, no emails or codes), characters, cabinets and the two live rooms' codes and chair passwords; logs `demo.opened`.
  - `crisis_view_as(p_member)`: for the demo, any signed-in account may act as anyone not on an account; inserts a `crisis_view_tokens` row (sha256 of a random token, 2 hours, `created_by` = the real account); the client keeps it in THIS TAB (`sessionStorage gavelling-crisis-view-token:<conf>/<crisis>`, `src/lib/crisis/client.ts`) and sends it as `x-crisis-token`; `crisis_me()` resolves it.
  - `crisis_my_list()` adds the demo with role `visitor`; `/crisis` (`src/app/crisis/page.tsx`) shows its `TryAsPanel demo` ("This demo is shared, so other people trying it see what you write").
  - `crisis_activity` logs every write in the demo with the real account (`crisis_actor()`); `_crisis_demo_no_invites` and `_crisis_demo_keep_accounts` guard it.
- Use: 31 accounts ever, 121 opens and 430 writes in the last 30 days. The master has been changed by visitors (decisions Part 50: Cuba now under ExComm after test edits).
- Master size: cabinets 2, characters 15, character_secrets 12, character_players 18, members 25 (1 on an account: Peter), directives 60 (73 KB), directive_coauthors 3, directive_notes 17, news 22, meetings 14, meeting_responses 1, map_regions 7, shapes 3 (14 KB), units 9, resource_types 6, resources 8, resource_log 19, map_log 18 (28 KB), backroom_messages 3 (+3 reads), messages 1, notifications 587 (127 KB), activity 627, gifts/drafts/invites 0. Media: 44 files, 12.8 MB in the public `crisis-media` bucket under the crisis id.
- Live rooms (Sessions): 03FAAB and 3CB468, 15 delegates, 5 speakers_list rows, 8 messages, 12 country slots. Linked only through `crisis_cabinets.conference_committee_id` (UNIQUE) → `conference_committees.session_id`.
- Server logic: 150 `crisis*` / `_crisis*` functions (about 2,700 lines of plpgsql), 91 triggers on 22 crisis tables, 11 crisis triggers on other tables (roster and press sync on `conference_allocations` / `committee_country_slots` / `conference_committees`, chair invites, gifts), cron `crisis-meetings-forward` every 5 minutes. Live updates: `crisis_ping` broadcasts a content-free `{t, op, id, cab}` on topic `crisis:<id>`; `src/lib/crisis/live.ts` re-reads slices through RLS.
- Client surface: `src/lib/crisis/api.ts` makes 62 distinct RPC calls and reads/writes 21 tables; the whole crisis app (`src/app/crisis`, `src/lib/crisis`, `src/components/crisisRoom`) uses 72 distinct RPCs and 32 tables, and 30 files besides api.ts call Supabase directly (map, resources, history, performance, meetings, export, setup, command, room directives). Plus the Sessions runtime (`/chair`, `/delegate`, `committeeService.ts`) for the rooms.

## The approaches compared

### A. Client-local overlay (IndexedDB)

How: read the master once (a snapshot RPC); intercept every write for the demo crisis in api.ts and the 30 direct-call files; store it in IndexedDB; every read merges snapshot + overlay; live updates become a local event bus (BroadcastChannel between tabs).

What would have to be re-implemented in JS, because today it lives in the database:
- Visibility per role, the heart of "Try it as": RLS on directives (covert, private/public, cabinet scope, co-authors, chair-first routing), fog of war (sight circles per unit kind, regions per cabinet), character secrets, staff-only notes. Without it a delegate sees everything and the demo lies.
- Flows: numbering (`no`, `cabinet_no`), chair approval and request-changes, assign / answer / resend / withdraw, co-author invites and "send without co-authors", outcomes with map and resource effects (`crisis_apply_map_set_v2`, `crisis_adjust_resource`, `crisis_give_spare`), meetings (request, decide, clock, the 5-minute forward cron), backroom messages and reads, news publish and press review, character moves (members follow, room seats move), resource start rows, map and resource logs feeding History, Performance and Impact, notifications (about 10 notify triggers), hate filter.
- The live rooms: `/chair/[code]` and `/delegate/[code]` are the Sessions runtime (realtime sync, optimistic writes, RPCs, AGENTS.md rules). A local copy of that is out of the question, so rooms would stay shared.
- Rough size: 4 to 6 weeks, and every future crisis feature built twice (database and JS), with silent drift. Multi-tab and "switch role" need careful local state.
- Gains: zero database load, signed-out access trivial, nothing to clean up.
- What breaks: anything the overlay forgets reads the real master (leak) or fails; uploads (need the server anyway); the rooms; History/Performance numbers.

Verdict: not worth it. The crisis app is database-first by design; A rebuilds the backend in the browser.

### B. Per-visitor server sandbox (full clone)

How: `crisis_demo_sandbox()` copies the master into a new crisis owned by this browser or account, hidden from every list, with no emails and no real people; reused while fresh; re-cloned when the master version changes; deleted after N hours idle by a cron.

- Rows per clone: about 270 (all of the above minus notifications and activity), about 150 KB; with the master's 587 notifications it would be about 860 rows / 280 KB, so notifications are not copied (see step 3). Rooms add about 25 rows each if made (below).
- Load on the Medium plan: one clone is ~270 inserts plus their triggers (hate-filter regex on text columns, pings deduplicated per statement): estimated 30 to 80 ms of one connection. At today's traffic (about 4 opens a day) it is nothing; at 100 times today (400 new sandboxes a day) it is about 110,000 rows a day created and deleted, well inside the plan. Reads per open sandbox equal one person in a real crisis today (Part 45 made access checks cheap). The real cost is idle rows: 24 hours of 400 sandboxes = about 100,000 rows, 60 MB at most.
- Try it as: unchanged in spirit. The sandbox has the same 24 people (Peter's account seat is left out, as `crisis_demo_try_as` already does); the visitor picks one; a view token for THAT sandbox member is minted; switching role mints another. Because all roles live in one private copy, "send a directive as Khrushchev, switch to the backroom, answer it, switch back and see the reply" works exactly like the real product.
- Cloned vs shared read-only: map base layers and basemaps are static files and stay shared; media (portraits, logos, banners) are URLs into the public bucket and stay pointing at the master's files (never copied); the conference stays shared (read only). Cloned: every crisis_* row. Rooms: see C.
- Gains: full fidelity, every role, live updates, History and exports all correct; future features come for free if they live in crisis tables.
- Costs: one migration (clone function, ownership, guards in side-effect triggers, list filters, cleanup cron) and a handful of client files; a clone list to maintain.

### C. Hybrids considered

- **C1, B-lite (recommended).** B with: no notifications or activity copied; timestamps shifted so the copy looks fresh; Sessions rooms made lazily only when the visitor opens one; sandboxes kept in a hidden holder conference so no conference roster or press sync ever touches them. Same fidelity as B, about half the rows, and no cross-talk with Gavelling Test MUN.
- C2, copy-on-write in the database (sandbox rows only for changed rows, reads union the master): every RLS policy and every read function would change. Rejected: B's full copy is only 150 KB.
- C3, A for the map only (pan, fog toggles local) and B for the rest: the map's writes (unit moves, borders) must reach directives, History and other roles, so splitting them gains nothing.
- C4, a warm pool of pre-made sandboxes for an instant first open: unnecessary while a clone takes under 100 ms; revisit only if cloning ever gets slow.

## Decisions inside the recommendation

### Ownership and signed-out access

- `crisis_demo_sandboxes`: `crisis_id` (pk, the copy), `master_id`, `master_version`, `owner_user uuid null`, `owner_hash text null` (sha256 of a random browser secret kept in `localStorage gavelling-crisis-demo-secret`), `created_at`, `last_used_at`. One sandbox per owner. RLS on, no policies (RPC only).
- Signed in: owned by `auth.uid()`. Signed out (if the owner says yes): owned by the browser secret, passed as an argument to the demo RPCs (anon-callable). Signing in later adopts the browser's sandbox.
- Abuse bounds (all in the database, failing closed with a sentence): at most 1 live sandbox per owner; a global cap on live sandboxes (start 500) and on new sandboxes per hour (start 120); re-clone of the same owner at most once a minute; signed-out creation additionally limited per IP through a thin Next route `/api/crisis-demo` (10 per IP per hour, the same pattern as `/api/conference-view`) plus Vercel's bot protection. Nobody else ever sees a sandbox, so slurs or spam have no audience; the hate filter still applies. Uploads: see open questions.

### "Always updated": the master version

- `crisis_demo_master(crisis_id pk, version bigint, changed_at timestamptz)`: bumped once per statement by the existing demo write path (`_crisis_demo_log` already fires on 17 tables for the demo; add backroom messages, coauthors, map/resource logs) when the crisis is the master and the write is not a clone. A separate table, so no recursion through the `crises` triggers.
- `crisis_demo_sandbox()` compares: same version, reuse; older, delete and clone again ("The demo was updated, so you start from the new version"); the layout of a sandbox asks `crisis_demo_status(crisis)` on load and on tab focus and shows "A newer demo is ready · Start fresh" without throwing work away mid-click.
- Visitors no longer write to the master: `crisis_demo_try_as` and the demo branch of `crisis_view_as` stop serving the master to visitors; only its real staff (Peter) edit it, so every master write is a deliberate update.
- Before launch, the master needs a clean-up (Cuba back to the Presidium, test directives and meetings pruned, `scratch-reset-jcc-map.sql` is a start), because every visitor now starts from it.

### Making a copy that feels live

- New ids: `new_id = uuid_v5(sandbox_id, old_id)` style (md5 of both, deterministic), so every foreign key and every uuid inside jsonb (settings, directive actions, map features) is remapped by one function over the row's text, without a lookup table.
- Timestamps shifted by `now() - master.changed_at`, so "waiting 3 minutes", meeting times and the in-world clock look current. Directive numbers and `next_directive_no` copied as they are.
- People: `user_id`, `email`, `access_code`, `token_hashes`, `last_seen_at`, `crisis_email_at` nulled; Peter's account seat skipped (references to it set null).
- Side-effect triggers are told to stand down during the copy by a transaction-local setting `crisis.cloning = 'on'`: the notify triggers (directives, notes, news, meetings, characters, units, shapes, regions, resource log), `_crisis_demo_log`, `crisis_map_logger`, `crisis_resource_start`, `_crisis_track_player`, `crisis_character_seat`, `_crisis_character_room_move`, `crisis_sync_seat_picture`, `crisis_characters_move_members`, `crisis_cabinet_gone`. Kept on: `crisis_touch`, owner checks, numbering triggers (copied values win), the hate filter (the master is clean; cheap). Pings are harmless (nobody listens yet) but can stand down too.
- The bell starts empty except for a few made-up welcome notices per role? Open question; default: empty.

### Rooms (the Sessions live room per cabinet)

- Phase 1: a sandbox has no rooms; the Try it as room chips ("Chair the room", "A delegate's room view") and Command's "Join as chair" / "Watch only" say "The live room is part of your own crisis" (or are hidden). Without this, the demo would send visitors into the master's shared rooms, which everyone sees.
- Phase 2: `crisis_cabinets.room_id uuid references committees(id) on delete set null`; `crisis_demo_room(owner, cabinet)` makes one standalone room lazily (copy of the master room's settings and 15 seats, new code and chair password; about 25 rows), removed by the existing `delete_expired_committees` 24 hours after its last activity and by the sandbox cleanup. Nine functions that today reach a room only through `conference_committees.session_id` learn `coalesce(cb.room_id, cc.session_id)`: `crisis_chair_rooms`, `crisis_for_room`, `crisis_room_directives`, `crisis_room_review_directive`, `crisis_demo_try_as`, `crisis_character_seat`, `_crisis_character_room_move`, `crisis_sync_seat_picture`, `crisis_give_spare`, `crisis_publish_news` (room broadcast part). Check that `committees.session_origin` accepts a new value such as `crisis_demo` or use `standalone`.

### Where sandboxes live

- A hidden holder conference "Gavelling Crisis Demo" (slug `gavelling-crisis-demo`, private, a test-word name so it can never be public, no committees, Peter its only organiser). Sandbox crises get slugs `s-<10 hex>`. Why not Gavelling Test MUN: `crises` is unique per (conference, slug) only, but the statement-level roster triggers and `_crisis_sync_press` run "once per crisis of the conference", and `crisis_my_list` / Manage > Crisis list every crisis of a conference to its organisers; in a conference with no committees none of that touches the copies.
- The trade-off: crisis pages show the holder conference's name and logo, not Gavelling Test MUN's (the crisis name, picture and cabinets stay the master's).

### Clean-up

- Cron `crisis-demo-sandbox-cleanup` hourly: delete sandboxes with `last_used_at` older than 24 hours (bumped by `crisis_demo_sandbox`, `crisis_demo_view_as` and the existing heartbeat), at most 200 per run, with `crisis.cloning`-style stand-down (`crisis.dropping`) so the cascade over 22 tables fires no notifications, pings or activity inserts; delete their rooms; queue their uploaded files (if uploads are allowed) for an edge function like `cleanup-chat-attachments`.
- `crisis_activity` rows cascade with the crisis. If the owner wants the "who did what" record kept, give `crisis_activity.crisis_id` `on delete set null` plus a `demo_master_id` column first.

## Build steps

### SQL (record `docs/crisis/sql/068_demo_sandboxes.sql`, applied by the chat after a rolled-back test)

1. `crises.demo_of uuid references crises(id) on delete cascade` (null for real crises); index. `crisis_is_demo(p)` returns true for `is_demo` OR `demo_of is not null` (so no email, invite refusal, account guard, activity log all apply); `_crisis_send_delegate_emails` also checks `demo_of` (it reads `cr.is_demo` directly).
2. Tables `crisis_demo_master`, `crisis_demo_sandboxes` (RLS on, no policies); the holder conference row.
3. Version bump in `_crisis_demo_log` (statement-level dedupe through a transaction setting, like `crisis_ping`).
4. `_crisis_demo_clone(master, owner_user, owner_hash) returns uuid`: sets `crisis.cloning`, inserts the crisis and then each table in FK order (cabinets, characters, secrets, players, members, resource_types, resources, map_regions, units, shapes, directives, coauthors, notes, news, meetings, responses, backroom messages and reads, messages, map_log, resource_log), remapping ids and shifting times. It reads the list of tables with a `crisis_id` column at run time and REFUSES to clone if one exists that it does not know (so a new table cannot be silently missed).
5. `crisis_demo_sandbox(p_secret text default null) returns jsonb`: finds or makes the caller's sandbox (caps, re-clone on version change), bumps `last_used_at`, logs `demo.opened`, returns `{conference_slug, crisis_slug, crisis_id, members, characters, cabinets, rooms, fresh, version}` (the shape of `crisis_demo_try_as`, so `TryAsPanel` reads it unchanged). Granted to anon only if signed-out is approved.
6. `crisis_demo_view_as(p_member uuid, p_secret text default null)`: like `crisis_view_as`, only for a member of the caller's own sandbox; token lifetime 24 hours; `created_by` = the account (null for signed-out; `crisis_actor()` then logs the owner hash's sandbox).
7. `crisis_demo_status(p_crisis)`: `{is_sandbox, mine, newer_available}`.
8. Visitors off the master: `crisis_my_list` drops `or c.is_demo` for non-members (and never lists `demo_of` rows); `crisis_demo_try_as` and the demo branch of `crisis_view_as` refuse the master for non-staff (or return the caller's sandbox; simpler to retire them and keep the functions for one release).
9. Stand-down checks (`current_setting('crisis.cloning', true) = 'on'`) at the top of the side-effect trigger functions listed above.
10. Cleanup function + cron; phase 2: `room_id`, `crisis_demo_room`, the nine room functions.

### Client

- `src/app/crisis/demo/page.tsx` (new; a static segment wins over `[conference]`): calls `crisis_demo_sandbox`, shows the Try it as picker for the sandbox ("Your own copy of the Cuban Missile Crisis. Nobody else sees what you do."), honours `?as=`; signed-out either opens the crisis sign-in pop-up (today's rule) or proceeds with the browser secret (if approved). Needs its own share picture (CLAUDE.md section 3) since the landing links to it.
- `src/lib/crisis/demoSandbox.ts` (new): the browser secret, `openDemoSandbox()`, `demoViewAs()`, `demoStatus()`.
- `src/lib/crisis/api.ts`: `loadDemoTryAs` / `viewAs` gain the sandbox variants; add the new error keys (`crisis_demo_busy`: "The demo is very busy right now. Try again in a few minutes.").
- `src/lib/crisis/client.ts`: a sandbox's view token may live in localStorage (the copy is private), so a second tab stays in; keep the per-tab rule for real crises.
- `src/app/crisis/components/command/TryAsPanel.tsx`: drop the "This demo is shared" copy; in a sandbox the room chips follow phase 1 / 2.
- `src/app/crisis/[conference]/[crisis]/layout.tsx` (+ `ViewingAsBanner.tsx`): in a sandbox, "Back to my account" becomes "Back to the demo" (to `/crisis/demo`), plus "Start fresh" and the "newer demo ready" banner.
- `src/app/crisis/page.tsx`: the demo block becomes one card linking to `/crisis/demo` (no Try it as list there).
- `src/components/auth/CrisisAuthSide.tsx`: the bento stays; its CTA/copy points to `/crisis/demo`; if signed-out is approved, the red "You need a Gavelling account to try Crisis" box changes to "Try the demo without an account" (owner decision, Part 49 copy).
- Command / Staff / Setup in a sandbox: hide invite and email controls (the database already refuses them).
- Docs: decisions.md gets a new Part (the private demo), replacing Part 48's "shared" lines.

### Effort

SQL about 500 lines plus a rolled-back test of: clone, row counts per table, every role's view equal to the master's at copy time, no notification/activity/email rows during clone or cleanup, caps. Client about 6 files. Roughly 3 to 4 days for phase 1, 1 to 2 more for rooms.

## Risks

1. **Clone fidelity and cross-talk.** A uuid inside jsonb not remapped, or a side-effect trigger not stood down, means either a broken copy (a directive action pointing at the master's unit) or writes into shared things (the master's live rooms, the bell, the activity log). Mitigation: deterministic id remap over the whole row text, the holder conference, the explicit stand-down list, and the rolled-back test comparing every role's view.
2. **Drift.** Every future crisis table, or function that finds rooms through `conference_committees.session_id`, must be known to the clone. Mitigation: the clone refuses to run when an unknown `crisis_id` table appears (fails loud, the demo page says it is being updated) and a note in decisions.md.
3. **Growth and abuse, mostly if signed-out is opened.** Sandboxes, their activity rows and uploads pile up if the cleanup cron fails or caps are too loose; deleting a sandbox cascades over 22 tables with triggers. Mitigation: caps that fail closed, cleanup in batches with triggers stood down, a line in the daily founder report (live sandboxes, created today).
4. Also: the master must be curated before launch; the Sessions rooms are not private until phase 2; visitors lose their copy after 24 idle hours or when the master is updated.

## Open questions for the owner

1. Signed-out visitors: allowed (anyone with the link), or keep "you need a Gavelling account" (Part 49)? Signed-out raises reach; signed-in keeps a sign-up gate and the record of who did what.
2. When the master is updated, should a visitor's copy be replaced at their next visit (recommended), or kept until they press "Start fresh"?
3. How long is an unused copy kept: 24 hours (recommended), 7 days?
4. Keep the "who did what" record (crisis_activity) after a copy is deleted?
5. Uploads (pictures on directives, news, characters) in the demo: allow, with clean-up, or switch off ("Uploads work in your own crisis")?
6. The live room in the demo: phase 1 without it, or wait for phase 2 before launch?
7. The copies under a hidden "Gavelling Crisis Demo" conference (recommended, shows that name and logo) or under Gavelling Test MUN?
8. Starting bell: empty, or a few example notices per role so it does not look dead?
9. Who cleans up the master now (it carries test edits from 31 visitors), and should Try it as on the master stay for Peter only?
