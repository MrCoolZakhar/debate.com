# Crisis review, round 2 (owner, 14 Dec 2026)

Peter's notes from the round 2 board (https://claude.ai/artifact/Lrq8aa6CLwbLEBNLNkjKib). The 10 rules of `review-round-1.md` still hold everywhere. Positions are where the pin sits on the 1440x900 screenshot (x%, y%); the screenshots are in `/private/tmp/claude-501/s/260297105442/scratchpad/board2/shots/` (file names below).

## New thinking from this round

- **Fewer pages, fewer places.** A page that only repeats another goes (the delegate's Messages page, the crisis press desk). Things live where the person already is.
- **Delegates see the same designs as the backroom, with less detail** (Characters, Resources with graphs).
- **People are added by account, never by password.** A staff person is their email; no personal-code or password maker for staff.
- **Gone characters**: grey picture with a WHITE icon over it, never red.
- **One word where one word does** ("Date", not "In-world date"; no year where the date already says it).

## Director (as assistant)

### Command (01)
- Dead characters in Waiting for a Reply (11%, 28%): the overlap is a white icon over a greyed picture, not red. No delegate name (18%, 29%): just the character.
- Committee Rooms (82%, 33%): cabinets much less tall; give that space to Cabinet Resources.
- Header (37%, 10%): no year after the crisis name; the in-world date already has it. The status label (69%, 10%) reads just "Date".

### Notification bell (02)
- Meeting requests (76%, 15%): show the pictures of the characters asking to meet.

### Directives All open (04)
- The dead picture on "Needs a new character" (16%, 34%): even bigger.

### A directive opened (05)
- No Room chat button on this page (40%, 10%).

### Map (07)
- "See the map as" (93%, 9%): switching views must be obvious; today it is confusing.
- No Export tab beside Map and History (17%, 9%).

### Export (10)
- Export is its own entry in the left sidebar (4%, 80%), not a tab on the map page.

### Characters (11)
- "Perfect rework." Add the delegate's name (the person playing them) below each character, and the backroomer's small picture overlapping the top right of the character's picture (14%, 42%).
- Remove "Refresh seats and delegates" (89%, 9%).

### A character opened (13)
- Full rework of the character pop-up: concise, smarter layout. Today it is ugly.

### Cemetery (14)
- Opening a gone character brings up their earlier information (30%, 53%): the same character pop-up with their history.

### Resources (15)
- Change is just a pencil icon (11%, 52%).
- Instead of only the latest change line (24%, 26%), a small graph for every resource.
- Two columns of resources inside each cabinet's column (37%, 50%).
- Cabinet logo bigger (9%, 17%).

### Staff (16)
- Delegate pictures smaller so more fit (48%, 55%).
- (Drawing) the chairs move up into the cabinet's header, to the right of the cabinet name, as small pictures.

### A person on Staff opened (17)
- No name field: a staff person is just their email (38%, 46%).
- No "Make a new password": they need a Gavelling account (41%, 71%).
- Cabinet and role are chosen up in the header beside the picture (57%, 33%).

### Meetings (18)
- No "Asking the others" stage here (13%, 19%): just Waiting for a decision and Approved.

### Messages (19)
- A delegate's message to the backroom also comes up in the to-reply list (Waiting for a Reply on Command and the backroom queue), as priority after dead characters and meetings, before cabinet directives.

### Setup step 2 (23)
- The whole map fits on screen (narrower is fine). Look at how world charts frame a world map; consider more base maps.

### Setup step 5 (26)
- Do it like the Staff page (same pictures and grouping).

## Backroom
- A directive opened (30): still not open on the screenshot. Make sure clicking a directive in the backroom opens its reader (a check, maybe a screenshot timing issue).

## Chair
- Home (34): messy page, full rework.

## Delegate
- Home (37):
  - The speakers' list is cut off (11%, 60%): make it horizontal with slightly bigger pictures.
  - The "In the crisis now" card wastes space (25%, 64%): make it horizontal too, under the speakers' list.
  - Resources (19%, 90%) gets more space then.
- My directives (38): messy, redo the design.
- New directive form (39): it should open as a pop-up here, not sit inline on the home page.
- A directive opened (40): ugly, needs more character.
- Characters (42): the same view as the backroom's Characters, with less detail.
- Meetings (43): choosing characters is a dropdown with easy add.
- Messages (44): this page goes. The delegate's messages to the backroom live in the chat they already use with other delegates (a "Backroom" conversation there). No "BACKROOM" eyebrow anywhere.
- Resources (45): graphs and the same look as the backroom view.

## Press
- Press desk (46): remove the crisis press desk completely. Crisis press is the conference's Press Desk, which already acts for every committee (`/conferences/[slug]/press`, `send_press_release`). A press member who opens the crisis is sent there.
