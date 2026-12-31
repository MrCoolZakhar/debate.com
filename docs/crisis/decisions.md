# Gavelling Crisis: Owner Decisions

Peter's answers to the 42 plan questions (25 Oct 2026), plus the follow-ups the same day. These are rules; change them only with Peter.

## Scope and timing
- Conference crisis committees only. A standalone (Sessions) version maybe later.
- Version 1: a single cabinet, and a joint crisis with two rooms.
- Show a first version the week of 1 Nov 2026, test in week 3 of November, release on 24 Dec 2026.
- Name for now: **Gavelling Crisis**. Address: `/crisis/<conference slug>/<crisis slug>`; `/crisis` lists your crises.

## People and access
- Roles: Crisis Director, sometimes Assistant Crisis Directors, backroomers, front room chairs, sometimes press. There is no cabinet director.
- Everyone gets in with their Gavelling account, OR with a personal code and their own password issued by the Crisis Director. The committee room code also works in place of a personal code, but always with the person's OWN password (round 5): nobody gets in with a shared code alone.
- Set-up: the organiser switches Gavelling Crisis on for a crisis committee (a package choice), then the Crisis Director sets up characters, staff, the map and settings in `/crisis`.
- Backroomers own specific delegates by default (they know them best). They can still see every directive and claim any, and the CD can assign any directive to anyone.
- Backroomer powers are one setting for all backroomers (not per person).
- The front room chair cannot read personal directives by default; a setting allows it.
- Crisis Staff applications, once accepted, go straight to the crisis staff.

## Directives
- All types: personal, joint, committee, press release, communiqué.
- Required: title, receiver, action text. Everything else optional.
- Delegates see the outcome label (approved, partly works, denied, more detail needed, answer coming later) as well as the reply.
- Delegates do not see their place in the queue.
- Queue order can be changed; the default is the fair order (longest wait, then whoever heard back least recently).
- **No rounds.** The committee runs as one continuous session; nothing is held for a round.
- Committee directives go through Gavelling's existing documents and voting page.
- A reply can change resources, the map and the news in the same press.

## Communication
- Delegates chat with the EXISTING live-room chat (src/components/ChatPanel.tsx), exactly as in a normal committee room (Peter, 25 Oct 2026: reuse what exists, do not rebuild). The separate crisis chat was removed; the crisis_messages table (SQL part 6) stays unused.
- Crisis delegates have no working papers or draft resolutions (no Submit a document).
- Meetings happen in person; the app holds the request and approval. The backroomer and the CD can both approve; the chair only sees them.
- News reaches the live room as a pop-up, and everyone can see the history of all news.

## World
- Each character can carry a character guide (a file the CD attaches); the delegate opens it from My Character.
- Characters hold bio, picture, powers, secret goals, resources, units and map position.
- Resources are typed counters (per character and per cabinet) with a reason on every change.
- A dead or arrested character's delegate gets a spare character picked by the CD.
- Map: the real world (current borders) first. Borders by regions and provinces, plus a quick dragger: draw land a side holds as a shape and drag its markers for a finer outline.
- Fog of war per cabinet. Delegates draw orders that become directives; staff move units; no dice.
- **No running crisis clock.** The in-world date and time is set by the CD by hand and stays static until changed.

## Not now
- No AI anywhere yet.
- Pricing is decided after it is built. Set-up for organisers works like a shop: questions about what they want, then a recommendation, with packages such as Basic crisis and the Full package.

## How the work is done
- All crisis work on the `crisis` branch.
- SQL is applied directly from the crisis chat (Peter, 25 Oct 2026); every applied change is kept in `docs/crisis/sql/`.
- Every update is checked in a real room on Gavelling Test MUN 2027 (test codes in the git-ignored `.claude/crisis-test-codes.md`).
- Design: Gavelling ivory with a lot more red (dark red gradient rail, red tints, red gradient on bigger surfaces and some buttons), green accents kept.

## Round 3 (26 Oct 2026)
- Delegate page: three columns (small left column with the character, Request to speak and Chat side by side, the date, directives open, resources two per row; Send a Directive in the middle on one screen; News above My Directives on the right). No top status bar.
- Delegates can write clarifications on a directive at any time, like a chat. Drafts are never lost (directives, news, backroom replies autosave).
- News is numbered per cabinet; a story for every room takes the next number in every cabinet. The number shows big with the source.
- Backroom: the character is the focus (big name, title, cabinet logo); small tags for waiting, last heard back, length, backroomer; goals behind a disclosure; staff notes are always internal; a "+" adds actions to a reply (resources, news, a character's status, a unit move, a border); never hand a directive to yourself.
- Characters: visible to every role; backroomers edit only when the CD allows it (Edit characters power); the character pop-up is central with Profile, Directives and Performance (points).
- Points: directives sent, approved, partly worked, denied, cabinet and joint directives, meetings held; every value editable in Settings (src/lib/crisis/points.ts).
- Meetings: requested by delegates, approved by a backroomer or the CD, seen by chairs, marked held with what was agreed.
- Notifications: a bell for every role; rows are written by database triggers (troop movements a person can see, reveals, territory gained or lost, answers, news, meetings, status changes; for staff new and handed directives, clarifications, meeting requests).
- The sidebar is complete for every role (pages being built say so).
- Overlapping avatars copy the organiser Live Status emblem (one third outside the card's top edge).
- Organiser Live Status cards of a crisis room carry "Open Gavelling Crisis"; Manage committees carries the switch-on button.

## Round 4 (Peter, 26 Oct 2026)

Directives everywhere
- The directive's TITLE is the most important thing: at the very top of every directive card, the biggest text on the card, always fits (wraps, never cut). The number sits slightly overlapping the card's top edge as a small badge ("No. 13"). Tags and the rest go small, bottom right.
- The character is on the left: the portrait, with the name beneath it as two rows (short name big, full name small) per the no-ellipsis rule.
- My Directives (delegate) reads "11: Title".
- A directive shows the time the response came in (answered_at).
- Command "Waiting for a Reply": no explanatory line. Just the title with "17 directives open" at the top right, then straight into the directives.

Backroom
- A directive opens as a pop-up like the delegate's, shaped like the organiser committee editor (main pop-up with a side panel next to it). The side panel holds the actions: resources up/down, map moves (units, strength, borders), character status, news. All staged and applied the moment the reply is sent (crisis_answer_directive already does this).
- The outcome buttons (Approve etc.) can be clicked again to unselect before sending.

Crisis Director Command
- Less on one page. No awkward gaps around the war map. No News card on Command: that column is Needs Your Approval, with the "Crisis news" button there (we no longer say "crisis break").
- Front Rooms: a semi-live dashboard like the organiser Live Status cards.
- Cabinet Resources: the icon in a circle, the number under it, the change small beside it (green up, red down). Room for 6 to 8 per cabinet. "See all" opens a pop-up.
- Resources are cabinet resources. Individual (per character) resources come later.

Resources
- Clicking a resource opens its history as a graph; up is green, down is red.

Notifications and history
- Each kind looks different (its own icon and colour).
- Clicking a notification opens a pop-up showing what changed: for the map a small map showing the movement from where to where, for troops what changed (strength from and to), with "Open the map".
- A full history page: backroom and director see every change and who made it; delegates see what changed for their cabinet only, never who.

Meetings
- Start and stop a timer on the meeting itself (not strict); show who is in the room.

Delegates
- The directive form has no "To": title, "What do you want to happen?", themes. Joint co-authors are picked with their pictures.
- "Characters" becomes "Cabinet". A delegate never sees another character's directives or performance (profile only). The director decides whether delegates see the other cabinet and how much (Settings: hidden, names and pictures, full profiles).
- News without a picture is all text (no empty picture space). Delegates are not told whether news went to every room or only their cabinet.

## Round 5 (Peter, 27 Oct 2026)

Map
- It is called "Map", never "War map". History is a tab inside the Map page for everybody (/map?tab=history); /history redirects there.
- Tools: Select and Borders. No "Extend territory". Select picks a unit OR a territory (a country or a drawn area). A selected territory's border can be dragged: corners where there are few, otherwise press on or near the border to pull it out from that point. Borders: click a country to select and hand it over; click anywhere that is not a country to draw a new territory.
- No overlap: growing a territory over another's land cuts that land out of the other (crisis_map_regions.geometry holds edited country outlines).
- No "suspected" units.
- Fog of war: each cabinet sees its own countries and areas, plus a sight circle around each of its own units (army 450 km, navy 650, air 950, missiles 800, base 450, spy 220, submarine 500, other 400). Any other cabinet's unit inside one of those circles is visible to it automatically (enforced by the database); the backroom can still reveal a unit by hand.
- Characters stand on an exact spot (picked on a map) and appear on the map for the backroom and the director only.

Command (again: one screen, no page scroll at 1440x900)
- Map card: the cabinet view tabs at the very top with "Open the full map" beside them; no fog or fit view in the preview; the map fills the card with no gap.
- Cabinet Resources under the map, compact (an overview).
- "Crisis news" opens the composer in a pop-up.
- Waiting for a Reply rows: the title runs the full width; the character (portrait, surname, title) sits underneath.
- Front Rooms: "Join as chair" is the primary button; the other is "Watch only" (the read-only secretariat view, which cannot change roll call).

Backroom directive pop-up
- Looks like a chat, like the delegate's view: the directive and every note as bubbles, internal notes marked "Only staff", a composer at the bottom with the outcome chips, "Add internal note" and "Send reply".
- "What happens when you send" starts empty with a "+"; each chosen action is a card; several character changes, unit moves and borders can be added.

Chair
- Cabinet directives go to the cabinet's chair first (setting, on by default); the chair sends them to the backroom or sends them back with a note.
- The director can "Try it as" a chair and the press. Test chairs and press exist in the test crisis.

Test committee
- Each character's picture is its seat's picture in the live room (kept in sync by the database).

## Round 7 (Peter, 30 Oct 2026)

Design rule (standing): **no random white space.** Every card fills its slot, columns end level, no half-empty tiles, no odd alignment. If a column has room left, it gets a useful bento card (Needs Attention), never a white gap. Check every screen at 1440x900 for this before reporting.

- Directives tab = the one-by-one reader (one directive in focus, the rest stepping off to the right, smaller; click to bring forward, open to respond). The opened directive pop-up has no side rail of other directives and the normal text size. Facts and the responsible backroomer sit in the white field beside the character. Internal notes live in What Happens When You Send; its recap sits at the bottom, compact. Map actions open the map large in place of the pop-up's content (Back returns).
- "Being written": a reply typed in the last 5 minutes (crisis_directives.drafting_at) means someone is on it: it leaves Waiting for a Reply and is never moved by a rebalance.
- Command: Front Rooms look like the organiser live-wall room cards; a Needs Attention card fills the space under them; reassign from Waiting for a Reply; tighter resources.
- Meetings: requests and upcoming meetings first, held and declined as a one-line history; requests also show (above directives) on the backroom's Directives page and for chairs.
- Map: changes wait in a shared draft until "Send to delegates" (setting, default on), planned moves keep their line until sent, an undo button, territory of one cabinet merges when extended and never overlaps another's, the original country always shows underneath, characters on one spot fan out, other cabinets' characters hidden from delegates (setting, default off).
- Answering a directive is one transaction: news with its file is published by the database when allowed, and map edits ride in effects.map (part 20).
- Characters: a delegate name anywhere opens their profile; performance = speaking time and directives (incl. co-authored, breakdown on hover), with the same stats page as regular sessions.

## Round 8 (Peter, 30 Oct 2026)

- Never set `turbopack.root` in next.config (it made `next dev` spawn PostCSS helpers without limit and crashed the Mac twice). Agents run only eslint on their files; one build at the end by the lead.
- Command's live room pop-up: Cabinet Directives and Crisis News tabs instead of Documents; the crisis chair's home shows the same.
- Map: the unsent-changes bar sits top right outside the map; every map change (characters, units added or deleted too) waits for Send to delegates; drawing ends back on Select; Go back also undoes a discarded draft; History groups changes into batches and can bring the map back to a past point; no flicker on apply; the sight ring's line is clickable; unit deletes work; fog never leaves a no-longer-spotted unit visible; country ownership always shows to delegates; custom zones (up to 20 colours, name, description) and more map detail in the spirit of Google My Maps.
- Delegate directive form: Themes beside Kind on one row, a bigger text box, an optional image through a pin inside the box, shown inline in the chat. News images open full size. My Character shows the character on the map.
- Performance is ONE blended total (in-room session points plus directive points) with one breakdown; Statistics compares delegates on that blend.
- Cabinet settings open as a pop-up; meeting clocks run only from the database anchors.

## Round 9 (Peter, 30 Oct 2026)

- Cabinet directives are assigned to the Crisis Director first (the database does it, SQL part 27; after the chair's approval when the chair must approve). Personal and joint directives still go to the character's backroomer. Setting: Settings > Directives > "Cabinet directives go to the Crisis Director first" (`cabinetDirectivesToDirector`, default on).
- The Director gets a prompt on any staff page when one is waiting (`CabinetDirectivePrompt`, mounted in the crisis layout): Review opens it like a notification link, Allocate to someone else replaces the card with the staff list, X closes it. Handled ones are remembered per device; on page load only the last 30 minutes pop up; it waits while another dialog is open.

## Round 11 (1 Nov 2026): audit fixes and the owner's answers

Owner decisions (Peter, 1 Nov 2026):
- Chairs see their own cabinet only (enforced in the database), and only SEE meeting requests; staff decide them.
- Press has nothing to do with the crisis (Part 61); earlier crisis updates are read at the conference Press Desk.
- A character who dies or is arrested: staff are prompted to give a spare; the delegate keeps their directives and points, and in the room only the seat's name and picture change. Spare delegates (people without a character) can be added and given a character quickly.
- Cabinet directives always go to the Crisis Director; there is no "on duty". Max cabinets today is 2.
- Backroomers see every directive by default (a Director setting can turn it off).
- Points follow the person (all their characters together), no cap.
- A delegate can edit or withdraw a directive until it is answered. There is no claiming: directives are assigned automatically.
- Meetings: invited delegates accept or decline first (pop-up and tab); once all answered, or after 5 minutes, it goes to the backroom.
- Map sends are one notification ("N changes to the map") that opens a replay and a clickable breakdown.
- Several drafts for delegates and staff. Resource templates and more resource tools.
- Room chat shows which staff member wrote ("Crisis Team · Name").
- Not now: set-up and codes, security and logging in, packages, access expiry (archive will be premium).
SQL: docs/crisis/sql/028_chair_request_changes.sql, 029_audit_fixes.sql (parts 29a to 29h, 30a, 30b).

## Round 23: Hult MUN, the first real conference (13 Nov 2026)

Hult MUN (13 to 15 Nov 2026) runs a joint French Revolution crisis: National Assembly and Paris Commune, both conference
committees with live rooms. Its crisis is `french-revolution` (crisis id 999a9606-…), made from the two committees' seats:
one character per seat (32), every allocated delegate as a member with their account, every empty seat as a code-only
member named after the character, the two chairs with their accounts, and code-only staff (Crisis Director, Assistant
Crisis Director, Backroom 1 to 4, Press). Everyone has a personal code and a 6-digit password; the code sheet is kept
outside git (private/hult-crisis-codes.csv in the crisis worktree) and is NOT sent until Peter says so. Peter's own
account is an Assistant Director there, so cabinet directives go to the conference's own Crisis Director (the first
director by creation date).

Feedback from their Crisis Director, now built (SQL part 37, docs/crisis/sql/037_*):
- Chairs can see both cabinets: a setting, default off. Read only for the other cabinet; approving stays own cabinet.
- Cross-cabinet meetings: a setting, default on. Delegates invite other cabinets' characters by name and picture
  (crisis_meeting_people) even when "What delegates see of the other cabinets" is Nothing.
- Third parties on the map: an owner that is neither a cabinet nor a delegate (name and colour), offered wherever an
  owner is picked ("Someone else…"). A party that owns nothing drops out of the list; staff can rename or remove one
  (its land becomes nobody's). Stored in settings.thirdParties, owners checked by a trigger.
- Clarifications on cabinet directives: the writer, co-authors or the cabinet's chair answer; the chair gets the
  question as a pop-up and on the Front Room, and an answer goes straight back to the backroom (no second chair approval).
- The map opens on where the characters are when there are no units yet.

Round 24 (13 Nov 2026, Hult MUN set-up):
- "Chairs see both cabinets" is ON by default (SQL part 38); Hult has it on.
- Hult's in-world date is 25 June 1791, 09:00. Characters carry public-domain portraits from Wikimedia Commons, stored in our own crisis-media bucket (no portrait exists of Jean-François Varlet).
- The live-room pop-up sends a delegate of a crisis committee to the crisis, not to a seat.
- Old map underneath (setting historicalMap = 'etatmajor'): IGN's État-major map of France (1820 to 1866), open data, served through /api/crisis-tiles so visitors never call a third party; the map then zooms to street level (16). Zone and territory fills thin out over it.
- Landmarks (settings.landmarks): named places with a description, shown from street zoom with a Landmarks toggle; read only for now. Hult's 30 landmarks, 6 districts and 47 sections came from their Google My Maps file (districts and sections are zones of the types District and Section).

Part 40 (14 Nov 2026, SQL docs/crisis/sql/040_staff_invites.sql): backroomers join by email invite, on their account
("backroomers need an account and they get invited just like chairs would", Peter):
- On the Staff page a Director adds a NEW backroomer with a name and an email ("Send invite"). The database queues the
  invite email itself (crisis_invite_staff), the person opens /invites/crisis/<token>, signs in or up, and accepts; they
  become a crisis member on their Gavelling account. No personal code is made for them, and the Manage panel does not
  offer "Make a personal code" to a backroomer who has none.
- Pending invites are listed on the Staff page with Resend (same link again) and Cancel (asked in place). The list
  follows the crisis ping for crisis_staff_invites and crisis_members. An invite to an email whose account exists can
  only be accepted by that account. Assistant Director and press invites exist in the database but the Staff page still
  adds those roles directly.
- Members who already have codes (Hult MUN's backroomers) are unchanged, including "Make a new password".
- The invite email is written and rendered in the database, not in emailEvents.ts or defaultEmails.ts.

## Part 41 (15 Nov 2026): pending people in their role list, Add person as a pop-up

- Peter: "the manage feature should show pending people, so who don't have an account yet. also add person should be a pop up".
- Staff and Access no longer has a separate Pending Invites card. Each pending invite is a row in its role's list (Backroomers, Directors, Press), after the people already in, counted in the group's number: "Invite sent" and "Not joined yet, invited N min ago". Its Manage opens Resend invite and Cancel invite (asked in place). Accepting moves them into the list live.
- Add person opens as a pop-up (CrisisDialog), never a card in the page. CrisisDialog now lets an open GSelect take Escape first.

## Part 42 (15 Nov 2026): chairs are invited like conference chairs and join the crisis on accept

- Peter: "apply these two emails to noelia's chairs and invite them".
- Chairs use the ordinary conference chair invite (conference_chair_invites, /invites/chair/<token>). The trigger zz_crisis_chair_invite_accepted (_crisis_link_accepted_chair) links the cabinet's chair seat with that email to the accepting account, or adds a chair seat when there is none; it never blocks the accept.
- Carrera Espacial: Eunate Ágreda (NASA, eunateagreda@gmail.com) and Ricky Agudelo (OKB, ricardoagudelob4@gmail.com) invited 15 Nov 2026; their seats keep their codes until they accept.

## Part 43 (15 Nov 2026): a moved character leaves the old room; room points follow the person, for the time they played

- Peter: "moving someone to another cabinet should automatically mark them absent and move them to a different cabinet. points are counting with the PERSON, not the CABINET - not even just the character but the person who is playing him."
- Database (crisis_part43_move_cabinet_absent_points_follow_person): when a character's cabinet changes, the old room's seat goes absent, leaves the GSL and caucus queue, and its holder is signed out (a kick tombstone); a floor holder is left to the Moderator's device, which removes an absent speaker and logs the speech. The character's slot and allocations move to the new committee. `_room_remove_seat` keeps any seat that was ever present or scored.
- crisis_character_players records who played which character and when (trigger on crisis_members; backfilled: current players from the crisis's start, earlier characters from their first to last directive).
- Points: Statistics and the Performance tab count every seat of every character a person played, in every room, only for the time they played it (performance.ts personRoomSlices, playedBy); co-signed joint directives and meetings use the same time check. A character nobody plays shows all its seats' points.
- Hult: Louis XVI was set absent in the Assembly and James's old seat freed by hand (he moved before the trigger existed). Oliver Westlake has a personal code for Juigné; Rowan Pope's Commune allocation for Juigné is untouched.

## Part 44 (15 Nov 2026): the backroom can write again after answering

- HULTMUN backroomers (Prina Patel, Felix): "I cant send more than one message when responding to a directive ... it edits my initial approval." "Delegates can send multiple messages but not us."
- On an answered directive the backroom composer now has a message box and "Send message": a visible note (crisis_add_directive_note, p_internal false). The answer, its outcome and its effects stay as they were. "Answer again" is renamed "Edit the answer" (it still edits the sent answer).
- crisis_notify_directive_note (migration crisis_part44_backroom_follow_up_messages): a visible staff note notifies the directive's side (author, joint co-authors, a cabinet directive's chair) as "Backroom message on No. N". Internal notes still notify nobody.
- Not in this part: a follow-up that also runs map or resource changes. Those are made on the map or resources directly.

## Part 45 (15 Nov 2026): "Could not load notifications", again

- HULTMUN, many people at once. The bell read failed with database timeouts (500 / 504), at 11:11 and 14:51 UTC together with every other read: the database had run out of time and connections.
- Cause: access was checked row by row and every check ran crisis_me() (parse the headers, hash the code, scan the members: about 0.1 ms). The bell read checked all 3,900 HULTMUN notifications for each reader, 1.3 s a read, and each new notification makes every open bell re-read: 32,556 bell reads on 15 Nov, 11.7 hours of database time. Directives, co-authors (which checked every directive of every crisis) and notes paid the same price.
- Database (crisis_part45_access_checks_once_per_request):
  - crisis_me() remembers the member it found for the rest of the request (a transaction-local setting keyed on the exact headers, claims and crisis; the member row is re-read by id, so role, cabinet and character stay current; a miss is not remembered).
  - The notifications read rule asks crisis_my_member_ids() once per read (same precedence as crisis_me: code, "Try it as" code, account).
  - Co-authors and notes check only their own directive through crisis_directive_visible(id), which applies the directives read rule unchanged.
- Checked in rolled-back transactions before applying: every account member (31) and test codes see exactly the same notifications, co-authors and notes as before. Bell read 307 ms to 3 ms; the seven heaviest readers 4.9 s to 42 ms; co-author and note reads about 6 times faster.
- No app change needed; nothing to deploy.

## Part 46 (15 Nov 2026): add or change a person's email after they were added, and invite them

- Asked: can the Crisis Director add delegate emails after the characters are made? No: the email could only be typed when a person was added, it only linked an account that already existed, and nothing told the person.
- Staff and Access, Manage on anyone not yet on a Gavelling account (delegates, chairs, and anyone else but a Director) now has an Email field with "Send invite". It saves the email and emails an invite to that seat; accepting it on a Gavelling account links the account to the seat, keeping the character, cabinet and role. The same email again sends it again ("Resend invite"); a new email cancels the old link; "Remove email" (asked first) clears it and cancels the invite. The row's "Gets in with" says "Invite sent". Someone already on an account keeps the account's email (nothing to change).
- The invite email and the invite page name the seat: the character a delegate plays, or "the chair of <cabinet>".
- Refused in place: an address that is not an email; an address someone else in this crisis already uses (their name is given).
- Database (crisis_part46_member_email_invites): crisis_set_member_email (Directors only); crisis_staff_invites takes chair and delegate invites, tied to the seat through member_id; respond_crisis_staff_invite links a seat's invite to that seat (a removed seat, or one another account took, revokes the invite); the invite email and get_crisis_staff_invite carry the character and cabinet. Staff invites (backroomer, Assistant Crisis Director, press) work as before. A pending staff invite to the same address gives way to the seat's invite.
- Checked in a rolled-back transaction: bad email refused, set and change (old invite revoked, two emails queued, nothing sent), the page names the character, accepting links the account to the seat with the character kept, a seat on an account refuses a change, the staff invite path still refuses delegate.
- Not changed: Add person still only links an existing account when an email is typed; it sends no invite.

## Part 47 (18 Nov 2026): Gavelling Crisis stays private to Peter

- Owner: "for now it should only be the ones i create" and "there should be no trace of the crisis software beyond what i tell you".
- Found: Manage > Committees showed "Switch on Gavelling Crisis" on every crisis-type committee to every organiser; four organisers used it (iiiiiiimun "acc", SHAKESMUN II "GABINETE DE CRISIS", The National Athens MUN "Test Crisis (Claude)", MUNSUR 2027 "United Nations Security Council"; all empty: no members, no directives). /crisis listed them to Peter because a platform admin counts as every conference's organiser.
- Database (crisis_part47_only_peter_creates): crisis_creators (Peter only) and crisis_can_create(); crisis_enable refuses anyone else; crisis_my_list lists a crisis only to its members, its creator and the real organisers of its conference (no admin bypass).
- App: the Switch on button renders only for an account that may create a crisis (asked once per page); an existing crisis still shows "Open Gavelling Crisis" to its organisers. The empty /crisis list says "When you are added to a crisis, it shows up here."
- Owner, 18 Nov 2026: "have them exist as committees but not be part of the crisis part". The four crises other organisers made were removed (crises rows, cascading to their cabinet and, at Athens, three characters). Their committees, live rooms, seats and allocations are unchanged and are ordinary committees again: no "Open Gavelling Crisis", and /join seats their delegates normally. Left: Peter's three (GTMUN, HULTMUN, Carrera Espacial).

## Part 48 (19 Nov 2026): a shared demo behind sign-in, a record of who does what, and a slur filter

- Owner: sharing Gavelling Crisis with many people. /crisis asks for sign-in with a pop-up; signed in, people try the crisis as anyone through "Try it as", with no code; keep track of who does what; ban the N word, racial slurs and hate speech, while ordinary swearing stays allowed.
- Answers (owner, 19 Nov 2026): ONE shared demo (The Cuban Missile Crisis, 1962 on Gavelling Test MUN), every role including Director, the activity stored and read on request (no screen).
- /crisis: signed out, the sign-in pop-up opens on arrival (not when a `?code=` link brings a code user; the personal code card stays). Signed in, everyone sees the demo ("Demo · Try it as anyone below") with the Try It As panel; a visitor is not a member, so there is no link straight in. "Back to my account" in the demo returns to /crisis.
- Database (crisis_part48_demo_activity_and_hate_filter):
  - `crises.is_demo` (the demo; only a migration changes it). `crisis_demo_try_as` gives any signed-in account the people, characters, cabinets and rooms of the demo, without emails, codes or anyone on a Gavelling account. `crisis_view_as` allows the demo for any signed-in account, as anyone not on an account. `crisis_my_list` adds the demo with role `visitor`.
  - The demo sends no email (an invite there is refused, `crisis_demo_no_email`). Someone trying it as another person cannot change or remove a person on an account (Peter's own seat).
  - `crisis_activity`: every insert, update and delete in the demo across 17 tables (heartbeats left out), with the real account (`crisis_actor()`: the account that made the Try-it-as token, else the signed-in one), the person acted as, the changed columns and a short summary; plus `demo.opened` and `demo.view_as`. RLS on, no policies; read with the Supabase tools, for example `select a.at, u.email, m.display_name, a.action, a.summary from crisis_activity a left join auth.users u on u.id = a.user_id left join crisis_members m on m.id = a.member_id order by a.at desc limit 100;`.
  - `crisis_text_hateful(text)` and BEFORE triggers on 16 tables, in EVERY crisis, read only the columns people write words into and only when they changed: slurs (with leetspeak, repeated letters and spaced-out spellings) and calls to kill or gas a group are refused (`crisis_hate_speech`, shown as "That has a slur or hate speech in it, which is not allowed on Gavelling. Change it and try again."). Deliberately not on the list because they are also ordinary or historical words: Niger, niggardly, snigger, "chink in the armour", Negro in a historical document, dyke, Jap, kraut, and Nazi salutes (a WWII crisis may role-play them).
- Checked in a rolled-back transaction: 12 slurs and hate phrases caught, 23 ordinary words and swearing passed; a new account sees only the demo, gets 26 people with no email, tries it as Guest Director; a slur in a character's bio refused, swearing saved; Peter's seat, an invite email and switching the demo off all refused; the activity names the real account.
- Not covered: the live committee room's own chat (Sessions) has no slur filter; the shared demo can be changed by anyone trying it as Director (no reset yet).

## Part 49 (19 Nov 2026): a crisis-themed sign-in pop-up

- Owner: "the pop up should be different for crisis log in, it should be crisis themed so full redesign and indicate that they can't try crisis without an account. Showcase briefly a few core features like directive management, interactive map, resources, cabinets connected".
- `openAuth({ variant: 'crisis' })` (src/lib/authModal.ts) gives the same pop-up and the same steps (email, password, sign-up, Google, the questionnaire) a crisis look: `src/components/auth/CrisisAuthSide.tsx` replaces the picture on the left with a red panel ("A Live Crisis, Run From One Screen", a drawn directive card with made-up data and the overhanging round disc and overlapping co-author faces, then Directives, Interactive Map, Resources, Connected Cabinets and Breaking News, each with a gold line icon and one line), and the form side turns crisis red (red wash, red button, "Gavelling Crisis" beside the mark). The first step says "Sign In to Try Crisis" and, in a red box with a lock, "You need a Gavelling account to try Crisis. Making one is free and takes a minute." On a phone the red panel is the band above the sheet with the title and the five feature names as chips.
- Used by every sign-in button on /crisis, the automatic pop-up there, and the crisis pages' own Sign in. The ordinary pop-up is unchanged (the crisis CSS is mounted only with the variant and scoped to `.gv-crisis`).

## Part 50 (19 Nov 2026): the sign-in panel becomes a bento of the real demo

- Owner: "the side is too weird and uses design principles i don't like. you could show images of the map, have real character pictures, exact excerpts from crisis. kinda create a little bento chart of everything that is there. the icons in curved rectangles? HATE, never used them again".
- The feature list with icons in tiles is gone, for good (no icon inside a rounded-rectangle tile anywhere). The panel is now "Try the Cuban Missile Crisis, Live" over five white tiles drawn from the demo crisis itself: the map (`public/crisis/auth-map.svg`, the live map's land, sea, borders and cabinet tints for the Caribbean, generated once from `public/crisis/world-countries-50m.json`, with the quarantine arc 500 nautical miles from Cape Maisi, four of the demo's units drawn like the map's tokens and Castro's portrait pin at Havana), directive No. 3 with JFK's portrait on its corner and excerpts of its text and the backroom's reply, ExComm's resources as big numbers, the two connected cabinets with their logos and their characters' portraits, and the TASS front page with its banner. Portraits, logos and the banner are the demo's own files in the `crisis-media` bucket.
- The picture is a drawing, not a copy of the live state: Cuba is drawn in the Presidium's tint (the demo map currently has it under ExComm after test edits).
- Phone: the red band keeps the title and a row of seven portraits.
- The class names moved from `gv-cs-*` (which clashed with the Conference Spotlight pop-up's) to `gv-cb-*`.

## MIMUN 6.0 Marvel Committee (19 Nov 2026)

- Owner: "make a new Marvel Committee in MIMUN" and turn crisis on, single cabinet, the 2026 map, with his list of 21 delegates and characters, and "cool images for all the characters".
- MIMUN 6.0 (Nagpur, 21 to 22 Nov 2026, slug m62026) got a new crisis committee, Marvel Committee (live room 5FB18C), and its crisis `marvel` (id bfaa19f7-…, kind single, one cabinet "Marvel Committee", in-world date 21 Nov 2026 09:00, the ordinary modern world map). One seat and one character per delegate: 21 characters, each also a room seat.
- People: Krishiv Praveen Agrawal (Susan Storm) is linked to his Gavelling account; the other 20 have a personal code and password with their email saved, no invite sent. Vedant Chaudhari plays two characters (Mephisto and Namor), so he has two code seats with the same email; an account can hold only one seat, so he cannot later move both onto one account. Crisis Director: Shriwallabh Chabukswar; Assistant Crisis Director: Yugal Aswani (both on their accounts, added directly, no invite email). Peter is an Assistant Director, so cabinet directives go to their Crisis Director (the first director). Code-only staff: Assistant Crisis Director, Backroom 1 to 3, Chair (of the cabinet), Press.
- Codes are in private/mimun-marvel-codes.csv (outside git), NOT sent until Peter says so. Nothing was queued in email_outbox.
- Character pictures are freely licensed Wikimedia Commons photos (cosplay of the character, or the actor who plays them), never Marvel or Disney art, stored in crisis-media under the crisis id.

## Part 49b (19 Nov 2026): chair approval only when someone is in the chair seat

- Owner: "by default set that if there is no chair that the setting for chair approval is turned off".
- A cabinet directive goes to the chair first only when "Cabinet directives go to the chair first" is on AND the cabinet has a chair seat that someone is in: on a Gavelling account, or signed in at least once with its code. Before, any chair seat counted, so an unused code-only seat held every cabinet directive. Nothing stored changes; the setting still wins when off. The setting's hint says so. SQL: docs/crisis/sql/049_chair_approval_only_with_a_chair.sql.
- A Director using "Try it as" on the chair seat counts as someone in it from then on.
- Invites (owner, 19 Nov 2026, "Email invites"): 19 seat invites emailed through crisis_staff_invites and _crisis_staff_invite_email, one per code-only delegate seat with an email. Not invited: Krishiv (already on his account) and Namor (Vedant's second seat: his email now sits only on Mephisto, because one account holds one seat; Namor stays on its code).

## Part 50: invites on /crisis (20 Nov 2026)
- Jose Sánchez (La Carrera Espacial backroom) made his account on /crisis instead of through his invite link, so his invite stayed pending and /crisis said "No Crises Yet". His account was put on his existing backroom seat by hand and the invite marked accepted.
- /crisis now shows "Your Invites" for a signed-in person: pending invites for the account or its confirmed email (`crisis_my_pending_invites`), each with Accept, which runs `respond_crisis_staff_invite` like the email link.
- Accepting a staff invite sent for an existing code seat of the same role now puts the account on that seat instead of adding a second row (record: docs/crisis/sql/050_my_pending_invites.sql).

## Part 57: press inside the crisis, and set-up step by step (14 Dec 2026)
- Owner: "do run the press things", then "you can slowly start working on the setup… a brand new flow… one by one… name and date, selecting a map… adding the characters… resources before adding the staff… the hierarchy: every crisis needs a crisis director, the rest are optional".
- Press: crisis press (code seats, no cabinet) write releases on a Press desk inside the crisis (`crisis_submit_press_release`, at most 5 waiting each); directors approve on Command or News ("Approve and send", `crisis_publish_news`) or reject (`crisis_review_press_release`, status `rejected`). The conference Press Desk link is gone from the crisis nav. Published news for every room now also reaches press on the bell; a waiting press release, or a backroomer's news that really waits, tells the directors; the author hears published or not published. Record: docs/crisis/sql/057_press_in_crisis.sql (applied, migration crisis_press_in_crisis).
- Set-up: Manage gets a Crisis tab (only for an account allowed to create a crisis while part 47 stands; opening creation shows it everywhere). "Set up the crisis" switches the crisis on (always the full package; the Basic/Full question is gone) and opens /crisis/<conf>/<crisis>/setup: Name and Date, Map, Characters, Resources, Team. Done is derived from data (`setup/setupSteps.ts`); the Team step requires a Crisis Director ("Make me the Crisis Director" or an invite). Command's checklist gains "Name a Crisis Director" and a link to the flow.
- Maps: `settings.baseMap` is modern (default), a year, or a custom picture placed over the world. Years 1815 to 2010 come from Cliopatria (Seshat, CC BY 4.0, credited on the map; docs/crisis/basemaps.md); 2026 is the modern map. Region keys of a historical year are its own (`y1914:german-empire`), so changing the map after giving countries away warns first.
- The crisis date picker reaches 500 years back (the shared DatePicker's new `yearsBack`); before, a crisis could not be dated in the past.

## Part 58: cabinet directives in the chair's room, the room's decision mode, and the export (14 Dec 2026)
- From a conference's feedback: public and cabinet directives were not really public (nobody in the room could see or debate them); updates, press releases and cabinet directives waiting for approval should come up for the chair in the live room, be kept in the Documents tab, the voting part removed there, and Command should choose how the room decides; and directives and updates should export for delegates at the end.
- The chair's room (`/chair/[code]`, a crisis cabinet's committee) reads its cabinet's directives through `crisis_room_directives(code)` (the session chair password proves the chair, no crisis login) and shows waiting ones, crisis updates and press releases as cards from the bottom (`src/components/crisisRoom/`). Crisis news no longer comes up as top cards in a crisis room.
- Settings, "How the room decides cabinet directives" (`directiveVoting`): Chair decides (Introduce, Approve, Reject) or Committee votes (Introduce, then every present delegation votes one by one, For / Against / Abstain; more For than Against sends it to the backroom). The result is recorded through `crisis_room_review_directive`, the same core as the crisis chair's own approve.
- Documents in a crisis room: Directives and Crisis Updates tabs first; the Vote button and its path to /voting are gone there. Delegates also see their cabinet's public personal and joint directives.
- Export (Settings and History): one Excel file of every directive and every published update; "Download for delegates" keeps only answered directives that are neither covert nor private, and no notes.
- Record: docs/crisis/sql/058_directives_in_the_room.sql (applied 14 Dec 2026, migration crisis_directives_in_the_room, owner: "Yes, apply 058"). New room copy is English only for now.

## Part 59: open to organisers, hand-offs, templates, roster link, archive (14 Dec 2026)
- Every organiser can switch Crisis on from 24 Dec 2026 00:00 UTC (owner: "schedule that every organisers will be able to create a crisis from the 24th"); until then only crisis_creators. Record 059.
- Cabinet directives are never covert (owner: "there is no covert or non-covert for cabinet directives"): a trigger forces it, the Covert mark is gone from them, and their replies show in the room and to the cabinet.
- Hand-offs (owner: "fix all"): the author hears when the chair sends a directive to the backroom; nobody is told about their own action; a withdrawn directive clears the chair's and staff's unread notices; a cancelled meeting and a meeting confirmed without anyone deciding notify the people in it. "Answer coming later" keeps the directive in the queue and restarts its timer (owner: "leave in the queue but reset timer"). The assistant director gets cabinet directives only when they are the one handed them (owner: "that's fine"). Record 060.
- Templates (owner: "no casts of characters, add more resource templates, add unit and map presets"): 15 resource sets, 56 unit presets in six eras ("Start from a preset" in Add a Unit). The 12 map quick starts of this part were never offered and are deleted (23 Dec 2026); `settings.mapStartView` is still read while the map is empty.
- Delegates and seats added in Manage (imports included) reach the crisis by themselves: statement-level triggers on conference_allocations and committee_country_slots run the roster sync once per crisis; nothing is ever removed by it. "Bring in seats" is now "Refresh seats and delegates".
- Archive (owner: "hide the previous crises and basically archive them"): `crises.archived_at`; archived crises leave every list, the room redirect and the meetings cron; staff can still open them, delegates see "This Crisis Is Archived"; Manage, Crisis has Archive and Restore. Archived: The French Revolution, La Carrera Espacial, Marvel Committee, La Guerra Civil Española, Ho Ho Hold Your Fire. Record 061.

## Part 60: set-up steps follow the conference, press is the conference's press (14 Dec 2026)
- Owner (review round 1, `docs/crisis/review-round-1.md`): step 3 "not in step with the conference's committees; a crisis may have ONE cabinet; add Add a committee here"; step 5 "chairs are divided by cabinet. Press does not belong in the team: crisis press is the conference's own press, not allocated here". Step 1: the picture can be changed, one centred column on a slight backdrop. The "CRISIS SET-UP" eyebrow and the duplicate "Map / Pick the map" header are gone.
- Step 1: the crisis picture is `crises.settings.pictureUrl` (written by `crisis_patch_settings`; the file is shrunk by `shrinkImage` and stored in `crisis-media/<crisis>/cover/`); the conference logo shows until one is picked. Other screens may read `settings.pictureUrl` too.
- Step 3: the cabinets shown are exactly the crisis's cabinets, each a committee of the conference (`crisis_cabinets.conference_committee_id`); a crisis has one cabinet or several. "Add a committee" (`setup/AddCommitteeDialog.tsx`) either makes a NEW crisis committee (`crisis_create_cabinet(p_crisis, p_name, p_short)`: creates the conference committee of type crisis, whose live room the usual trigger makes, and adds it as a cabinet with a starting colour from a palette) or adds a crisis committee the conference already has (`crisis_add_cabinet`). The step says how many crisis committees of the conference are not in the crisis yet.
- Step 5: chairs are one group per cabinet with its emblem (a chair with no cabinet is under "No cabinet"). Press is not in the Team step.
- Press: whoever holds a seat in, or chairs, a press committee of the crisis's conference (the Press Desk rule, `_press_access`) is a `crisis_members` row with role `press` and no cabinet, written by the database (`_crisis_sync_press`; triggers `zz_crisis_press_alloc_ins/_upd` on `conference_allocations` and `zz_crisis_press_comm_ins/_upd` on `conference_committees`; `crisis_sync_roster` also runs it and reports `press_added`; the Team step calls it once on open). Additive: nothing is ever removed, manually added press members keep working, one member row per account per crisis. A conference with no press committee has no crisis press; the Team step says so and where to add one (Manage, Committees). Honest limit: an application accepted after its press seat was allocated has no trigger of its own; the next press change or one "Bring in seats" picks it up. Record: `docs/crisis/sql/064_press_from_conference_press.sql` (applied after a rolled-back test on the test crisis).
- SUPERSEDED by Part 61: crisis press was removed again; the Staff page no longer offers Press.

## Part 61: press switched over, delegate email, one price, database fixes (14 Dec 2026)
- Owner: press "don't have anything to do with crisis". Press only reads earlier crisis updates, at the conference Press Desk. Parts 57 and 60 on crisis press are superseded.
- Press removed (`066_press_switchover.sql`, migration crisis_press_switchover): the four press triggers on conference_allocations and conference_committees, `_crisis_sync_press` and its trigger functions, and the 'press' role in `crisis_add_member` and `crisis_invite_staff` are gone; `crisis_sync_roster` runs the roster core only. 5 press members were deleted (2 in the demo crisis, 3 in archived crises; none had an account, news, directives or notifications). `crisis_submit_press_release` and `crisis_my_press_releases` were dropped. `rejectPressRelease`, its Reject buttons and the press redirect screen are deleted from the app (23 Dec 2026); the database function `crisis_review_press_release` is still there with no caller. The Staff page and Team step no longer mention press.
- Press Desk: `press_crisis_updates(p_conference)` (SECURITY DEFINER, authenticated) returns the published everyone-visible news of the conference's crises, newest first, 150 at most, and `[]` unless the Press Desk already lets the caller in (`_press_access.eligible`). Shown as a read-only "Crisis updates" card with "Copy reference" (`press/PressCrisisUpdates.tsx`).
- Delegate email (`067_delegate_email_and_invite_copy.sql`, migration crisis_delegate_email_and_invite_copy): when the roster sync adds a delegate, `_crisis_send_delegate_emails` queues ONE email (conference, crisis, committee, character, link to /crisis/<conference>/<crisis>, "sign in with your Gavelling account"). Gates: not archived, not demo, not a test conference, and the person's allocation must be SENT (`allocation_sent`), so an unsent seat is never announced early; the sync re-runs when the allocation is sent. `crisis_members.crisis_email_at` is stamped on every existing member (never backfilled) and on each send, so nobody is emailed twice. Honest limit: a delegate whose allocation is never marked sent gets no crisis email. The 2-per-hour cap is the database's. Staff invites now say the committee and their subject names crisis and conference. The conference role page shows "Open your crisis" (`participant/CrisisEntry.tsx`, from `crisis_my_list`) to members of a non-archived crisis of that conference.
- Price (`065_crisis_price.sql`): `crisis_price()` is the one source (free until 24 Feb 2027, 2 credits per delegate per day afterwards); client `src/lib/crisis/price.ts` (`useCrisisPrice`, `crisisPriceLines`). No charging is built.
- Database fixes (`068_db_fixes_from_audit.sql`, migration crisis_db_fixes_from_audit): indexes on the unindexed crisis foreign keys; `crisis_enable` refuses a non-crisis committee (`crisis_not_a_crisis_committee`) and a crisis name with a test word (`crisis_name_is_test`); `crisis_issue_code` dropped (nothing called it); cron `crisis-prune` (03:40 UTC daily) removes read notifications older than 60 days and login failures older than 7 days.

## Part 62: the pre-launch audit (22 Dec 2026)
- Owner: "checks through all of Crisis... the small mistakes immediately fix... the bigger ones, flag to me". Records 070, 071, 072 (applied) and 073 (NOT applied: only with or after the production push of the same day, because the older client reads `select('*')`).
- Staff-only notes (a unit's "Note for the crisis team", a meeting's "What was agreed") come from `crisis_staff_notes`; `loadMap` and `listMeetings` name their columns. Never go back to `select('*')` on crisis_units or crisis_meetings.
- The demo: a signed-in visitor who is not in it lands on "Try it as" (`layout.tsx`, `DEMO_ID`); visitors cannot delete its people or characters, add cabinets, archive it or bring in a roster. Texts, map and settings can still be changed by visitors (part 63 resets it).
- Points and statistics count a directive only once it reached the backroom (`reachedBackroom`, `src/lib/crisis/format.ts`), so every viewer gets the same number.
- History, export and backroom messages are read in pages of 1,000 (the API's cap).
- Country names, the character picker and the location picture use the crisis's own base map (`baseMapFile(settings.baseMap)`).
- The crisis team's chat name ("Crisis Team") is never the default Moderator of a room: every "first chair" fallback goes through `firstChairName` (`src/lib/crisis/staffChatName.ts`).
- Old conference slugs redirect on /crisis too (`src/middleware.ts`).

## Part 63: after the audit (Peter, 22 Dec 2026)
- Moved delegates: "if a delegate is moved to another cabinet, they get access to the other cabinet from there onwards... until they get the new character, they can't actually send directives... locked and wait for another character. It will be assigned soon." Every composer shows Locked with no character, or a dead, arrested or missing one (`delegate/characterLock.tsx`; the database refuses with reason `inactive`, status `waiting`); reading and withdrawing stay. Earlier characters open read-only with their private conversation of that time (`crisis_my_past`). Someone who once played a character is never seated again by the roster sync; the crisis team does it.
- Manage and Crisis follow each other (074): an allocation moved, removed or given in Manage moves the delegate (`zy_crisis_follow_allocation`; people placed by hand, with no allocation, are never touched); a swap, a spare or another character given in Crisis moves the allocation (only an existing one: Crisis never creates an allocation or changes an application). An active character made in Crisis gets its seat in Manage; renaming renames the seat; deleting removes an empty seat, and a deleted character is not made again (`crisis_dismissed_slots`). Seats read "Old - New" (`crisis_allocation_trails`, `src/lib/crisis/allocationTrails.ts`). Loop guards: `crisis.from_manage`, `crisis.from_crisis`, `crisis.swapping`, `crisis.keep_slots`; every one of these triggers catches its own errors, so Manage never fails because of Crisis.
- A renamed committee renames its cabinet; a chair taken off the committee leaves the crisis; deleting a crisis's only committee archives the crisis.
- Remove a cabinet (`crisis_remove_cabinet`: Director or organiser, never the last, never the demo) and join two crises of one conference (`crisis_merge`: the other's directives are numbered after these, a person in both becomes one, the same country in both keeps this crisis's owner, the other is archived empty). Both ask in place.
- Joint directives cannot be edited once sent (`joint`).
- One map send: `crisis_send_map_draft` applies and clears the unsent changes in one transaction. Never send a draft with `crisis_apply_map_set_v2` from the browser again.
- A delegate reads colleagues through `crisis_cast` (no powers, guide or, when hidden, position) and `crisis_people` (own cabinet and staff only). Never read `crisis_characters` directly on a delegate's screen: its read rule is narrowed with 073 after the production push.
- The demo reset: `crisis_demo_take_snapshot(crisis, 'baseline')` stores the starting copy, cron `crisis-demo-reset` (minute 3 of every hour) puts it back: every hour on 24 Dec 2026, every 2 hours on 25 Dec, then daily at 04:00 UTC. It writes only what differs. After changing the demo on purpose, take the snapshot again, or the change is gone at the next reset.
- Statistics: one shared room cache; the crisis team reads a room at most once a minute, delegates and one-cabinet chairs every 5 minutes (`src/lib/crisis/performance.ts`).
- Map: the world is sent to the map once and only outline changes send it again; library, worker and borders start before the crisis loads (`map/preload.ts`). Data files carry `?v=` (`MAP_DATA_VERSION`): bump it when a file changes.
- Six new articles under `/blog/mun-*crisis*` with pictures of the demo in `public/blog/crisis/`.
- The lock holds in the database too (077, `_crisis_need_character`, error `crisis_character_locked`): notes, edits, co-signing, meetings and backroom messages. Declining a meeting or a co-signature, and withdrawing, stay possible.
- Second audit (078): allocations moved from Crisis run with `app.trusted_write` so the application's assigned seat follows even when the director is no conference organiser (payment and status are not touched); a removed cabinet's private news becomes drafts; a past character shows only the messages of the time the person played it.
- Reads (076): `crisis_my_access()` works the viewer out once per query (directives and notes). A new policy on those tables uses it, never a chain of `crisis_*` functions per row. Notification pings name their people (`m`), live re-reads are spread over 0.25 to 1 s, and a hidden tab reads nothing until it is seen again. Demo visitors: 40 new writes per 10 minutes, "Try it as" included.

## Part 64: the demo cleaned, three questions answered (Peter, 22 Dec 2026)

- **Cabinet directives in the room are decided by anyone with the chair password.** No account lock; never add one unasked.
- **A crisis invite opens only for the account whose email was invited.** A different signed-in email stays refused.
- **"#1 MUN Crisis Tool in the World" stays** on /crisis.
- **The demo is clean** (079): test directives, news, broadcasts, notifications, spare characters, map paint and joke replies are gone; everyone is alive; the US is ExComm's; the test players carry made-up names. Five directives wait for a reply, one waits for the ExComm chair and one meeting waits for approval, so a visitor always has something to do.
- **Every reset re-dates the demo**: `_crisis_demo_shift` moves the times in the `baseline` copy by the copy's age, so waiting times start at 4 to 18 minutes. Change the demo on purpose, then run `crisis_demo_take_snapshot(demo, 'baseline')` right after a reset, never hours later (the waiting times would be stored as hours).
- The demo as it was: snapshot `before-cleanup-2026-12-22`.

## Part 65: the chair's room pop-up, phones and the demo's first screen (Peter, 22 Dec 2026)

- **A new cabinet directive pops up in the chair's live room like in the backroom, but never while a delegate speaks**: "you stop the timer of the delegate, and about 2 seconds later, the thing comes in." `RoomDirectivePopup` with `crisisHold` (AGENTS.md, DOCUMENTS). Cabinet directives only, the Moderator only. The old cards at the bottom covered Start and Right of Reply; never bring them back.
- **Not deciding now sends it to Documents**, "and they can view it in the same way there": Documents > Directives lists the waiting ones first and opens the same card in place of the list. The Documents tab counts them.
- **Request changes works from the room too** (`crisis_room_request_changes`, 080), so the room and the chair's crisis page offer the same three answers.
- **The demo starts with "Who Do You Want to Be?"** (`command/DemoPicker.tsx`): five big choices, "Someone else" for the full list, and "Change person" in the top bar comes back to it.
- The reply window's side panel shows its six choices big from the start; the red band keeps room for the overhanging portrait, so a picture never covers a title.
- Resources with no amount are one small row of "add" buttons, never full tiles. On Command the resources card is as tall as its content and the queue shows whole cards only.
- On the map a unit's or a character's name wins over a city's or a landmark's, which tries the other sides of its dot and then hides (`map/labelSides.ts`).
- On phones every crisis field is 16px (iOS does not zoom) and every crisis button at least 38px tall (`crisisKit.tsx`); messages show the list or the thread, never both.
- On a phone Send a Directive comes right under the character, above My Directives.
- **The demo has no wait between directives** (`cooldownSeconds` 0, in the `baseline` copy): every visitor who picks Kennedy is the same Kennedy, so one visitor's directive blocked the next one for three minutes. The write limit per visitor (076) still holds.
- City dots come with their names (`map/cities.ts`), and a resource's graph starts at its starting amount, never at zero.
- An EMPTY field with the cursor in it never holds the room pop-up back: the "Add to speakers list" field has the cursor most of the time.

## Part 66: the demo opens early, the public page reworked (Peter, 22 Dec 2026)

- **The demo is on production since 22 Dec 2026**, two days before every organiser can create a crisis. It resets every hour until the end of the 24th (081). 073 was applied right after that push: staff-only notes left the network data, and a delegate reads only their own row of `crisis_characters` (colleagues come from `crisis_cast`).
- **/crisis**: no crossed-out price and no pill; "Free until 24 February 2027" is plain text beside Get in touch. The price after the launch is only in the guide's answer.
- **Get in touch is a pop-up for signed-in people** (`landing/ContactCrisis.tsx`): one message, sent through `/api/contact` with the account's email. Never a mailto.
- "One Tab for All Crisis": the four apps drawn like the real ones with their real icons, behind one browser tab. No REPLACED stamps.
- "How a Crisis Runs" stays on one line.
- "Act Straight From the Reply": exactly the six actions the reply offers (`directives/EffectsPanel.tsx`); change both together.
- The four roles are full-width bands, each with a massive name and its own colour.
- **The site nav is a direct child of the page, never inside a section.** It was inside the hero, whose own stacking (`isolation`) let every later section draw over the top bar and the phone's bottom bar.

## Part 67: resources of different kinds and sizes, and the public page's ten rules (Peter, 22 Dec 2026)

- What the whole crisis shares is a pie. The tiles' layout changed the same evening: see Part 68.
- **Shared totals** (082, `kind = 'shared'`): one fixed amount divided between the cabinets (world opinion, seats, oil fields). The slices never add up to more; what is left is "Nobody". The backroom picks who loses; it starts on the biggest other cabinet. Works on the Resources page ("Move") and inside a reply ("Taken from" / "Goes to").
- **Numbers from the map** (`kind = 'land'` or `'units'`): land held in km² and unit strength by kind. The map sets them, the change log says "From the map", and nobody can type them, the director included. Not "countries held".
- **Delegates see the full pie**, every cabinet's slice. Unit counts stay with their own cabinet and the staff.
- Country sizes live in `crisis_land_areas`, filled from `public/crisis/land-areas.json`; load it after the deploy (end of 082). A new map file needs its sizes there.
- **A new NOT NULL column on a crisis table must also go into `crisis_demo_snapshots.data`**, or the demo's hourly reset fails.
- **/crisis follows ten rules Peter picked from a reel** ("apply all of this for the crisis page"): no small line over a title; no needless outlines; no green dots; one loud title and button per screen; room to breathe; real gradients, never a glow; grain on every gradient; numbers that move (`landing/Live.tsx`); parts that arrive one after another; a hero with depth that follows the mouse (`landing/TiltStage.tsx`). The hero dashboard now runs past the first screen on purpose, which replaces the older "whole dashboard on one screen" on this page only.

## Part 68: Resources rebuilt, one list for every cabinet (Peter, 22 Dec 2026)

- **Every cabinet holds the same resources.** Adding one adds it to every cabinet, each with its own starting amount. "Copy a cabinet", the plus on a cabinet and the row of suggestions at the bottom are gone. A resource a cabinet has no amount for yet is a "Not set" tile for whoever may set it (never filled with 0 by us).
- **The change log is one row at the top** (`resources/ChangeStrip.tsx`); "See all" opens the whole list.
- **The pie column has room for three.** With one or two, the free place says "Add a pie chart" and opens the shared totals. More than three scroll inside the column.
- The even two-in-a-row tiles lasted one evening: see Part 69.
- **Pies are never flat colour**: a gradient with grain, the biggest slice pulled out, the cabinets' logos over the rim, hatching for "Nobody" (`resources/SharePie.tsx`, used by staff, chairs and delegates).
- **Command compares the cabinets**: one named row per resource, one column per cabinet, up to four cabinets.
- No green dot in the red status strip.

## Part 69: Irregular resources, pins and Forces (Peter, 22 Dec 2026)

- **The tiles differ in size on purpose**: one wide, one tall, small ones beside it, then uneven pairs (`src/lib/crisis/forces.ts`, `mosaic`). The same layout in every cabinet, so the two sides compare. Never make them all equal again.
- **Pins**: whoever may change resources pins up to three; the pinned ones are the big tiles for everyone and come first in every list (`crisis_resource_types.pinned_at`, SQL 083). Until two are pinned, the first plain amounts fill the big places.
- **A small percentage is a ring**, not a graph. Pressing any tile still opens its history.
- **Forces**: ships, aircraft, troops and missiles sit in one band at the bottom of the cabinet. A typed amount and the units of that kind on the map are ONE entry ("193", "3 on the map"); what is only on the map shows up by itself. So "Ships on the map" and the other map-unit resources are no longer offered in Add a resource.

## Part 70: a calmer /crisis (Peter, 23 Dec 2026)

- The page's animation is lighter: things fade in once, and nothing keeps moving by itself.
- Five features, not four: the fifth is tracking resources, shown with the new dashboard.
- The main dashboard picture is a little smaller.

## Part 71: titles in the bar, no press releases, a quieter Command (Peter, 23 Dec 2026)

- **The page's name is in the top bar and nowhere else**, with no topic, conference or "Gavelling Crisis" beside it. A page never repeats it as a big heading. Command and the backroom's dashboard keep the crisis's own name as their heading.
- A page's own buttons (Add person, Add a cabinet) go in the bar through `PageActions` (`components/PageBar.tsx`) from 1200px wide. Narrower, or in a test view, they are a row at the top of the page. Filters and tabs stay on the page.
- **Conference press releases are not in crisis at all**: not on News, not as pop-up cards for the directors, not as cards or in the Updates tab of a crisis committee's room. They are approved on the conference's Press Desk. Crisis news drafts still pop up for the directors. This replaces what earlier parts say about press releases in crisis; the "Press release" directive is crisis's own and stays.
- **Front Rooms on Command reads only what changed** (`useRoomStates`): one live channel for all the rooms names the table, at most one read every 10 s, everything again every 90 s, and the old 10 s re-read only while the channel is down. It must not use `startSessionSync`: that keeps one channel per room in a tab, and the room pop-up's chat needs it.

## Part 72: the demo on the 1960 map, with pies (Peter, 28 Dec 2026)

- The country sizes are loaded, so Land held counts whole countries in every crisis. A crisis recounts at its next map change.
- The demo uses the 1960 map: the Presidium holds the Soviet Union, not today's Russia. World opinion (46, 31, 23 for nobody) and Land held are its two pies, and both cabinets have an amount for every resource. The numbers follow the picture on /crisis: change both together.
- "Missiles in Cuba" is now "Missiles", because ExComm has them too.
- Record and the way back: `docs/crisis/sql/084_demo_1960_map_and_pies.sql`.

## Part 73: no holes, no cut cards, and the demo every 3 hours (Peter, 28 Dec 2026)

- **The demo resets every 3 hours** (`docs/crisis/sql/085_demo_reset_every_3_hours.sql`), so waiting times stay believable all day. This replaces "daily" in Part 63.
- **Waiting for a Reply on Command leaves no hole.** Still whole cards only: the ones that fit share the height left over and fill it with the first lines of the directive.
- **A room card says its status in a word and the coloured rail, never a dot.** On a big screen it draws the floor as a centred stage from 300px, so it is never half empty.
- **The small map** keeps its colour key bottom left and its licence line bottom right. The line is required: move it, never remove it.
- **News for staff**: the form stays in view while the stories pass it in two columns. Stories stack in their own column, so a story without a picture leaves no hole.
- **Settings** is four columns on a laptop and fits one screen.
- **The delegate's two pies stand side by side**, and a column with more below it says so ("More resources", "More directives").
- **The checkmark reminder never opens inside a crisis.** The public /crisis page still shows it.

## Part 74: Meetings, Messages and Characters rebuilt (Peter, 28 Dec 2026)

- **Meetings is one board for the crisis team and the chairs** (`meetings/MeetingBoard.tsx`): waiting for a decision, approved and running, history. The oldest request is the big card. A chair sees the same board, runs the clocks, and reads "A backroomer decides this" where the buttons are. "What was agreed" never reaches a chair. The Front Room's meetings card uses the same cards. Delegates keep their own page.
- **Messages is a list, divided by cabinet, with whoever waits for a reply on top.** Waiting means the delegate wrote last, and it stays there until somebody answers. Longest waiting first, so opening a conversation never moves it. Every delegate is in the list, so there is no "Write to a delegate" menu. No directives on this page.
- **Characters: everyone is the same size, in the same format.** Never rank people by activity or importance. The cabinet's bar keeps its crest, the number of characters, the settings wheel and Add character. One portrait size for the whole page, chosen to fit the window (`character/useFigureSize.ts`).
- **A dead, arrested or missing character that somebody still plays comes first**, the same size, with a soft shine and the skull over the picture. Pressing the skull gives the player a new character. The others stay in the Cemetery.
