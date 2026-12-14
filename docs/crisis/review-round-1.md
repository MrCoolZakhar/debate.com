# Crisis review, round 1 (owner, 14 Dec 2026)

Peter's notes from the screenshot review board (https://claude.ai/artifact/8YVgJqaFwLsWWDrGTkoz5L), turned into rules and a work list. The rules apply to EVERY crisis screen and every role (director, backroom, chair, delegate, press), not only the screen a note was written on.

## The thinking behind crisis design (apply everywhere)

1. **No eyebrow headers.** No small capitals line above a title ("GTMUN · JOINT CRISIS · COMMAND", "WORLD", "CRISIS SET-UP"). The title alone, and the crisis name bigger.
2. **Icons and colour instead of names** where the set is known: a cabinet is its emblem in a disc of its colour (name in a HoverHint), never a word tab. Same for map view switches and resource columns.
3. **A label never wraps.** One line always. If it does not fit, shorten it, use an icon, or drop it ("Crisis team" can be "Backroom"; "4 changes not sent yet" goes away).
4. **The picture is the content.** Portraits are big and stand on their own, no card rectangle around them. People are shown by their picture everywhere (backroomer, submitter, assignee), with a quick way to change it.
5. **Cut text that changes no decision.** No hint lines under titles, no "6 resource types, 8 amounts" strips, no guide links where they are not needed, no explanations a 12 year old would not miss.
6. **One way to do each thing.** Remove tools that duplicate another (on the map: Draw area and Give land go; country is selected by default and regions are a filter).
7. **Details on hover.** Secondary facts appear on hover with a short soft animation, beside the thing, instead of being printed.
8. **Dead or missing characters**: the person's picture, slightly bigger, with a skull over it. Hover says "Assign a character"; a click gives them a new character, with the spare characters suggested right under it. Never a card running off the page.
9. **Compact.** Small gaps between cards; every crisis dashboard fits one screen (existing rule); a setup step fits one screen.
10. **Simple defaults.** Nothing has an "owner" until someone picks one; tabs open on the view that matters to the person ("Mine" even when it is 0).

## Work list by screen

### Command (director)
- Waiting for a Reply: dead characters as rule 8, not "Give a character" cards.
- Reduce the gap between directive cards, cabinet ones above all.
- Remove the eyebrow; bigger crisis name.
- Map tabs: cabinet emblems with colours instead of names; "Crisis team" one line (maybe "Backroom"); remove "4 changes not sent yet" from Command.
- Committee Rooms: remove the header for space.
- Swap Needs Attention and Cabinet Resources: Cabinet Resources gets the bigger slot in 2 columns; Needs Attention becomes a nicer overview.
- The status block (in-world date, directives open, online) moves to the far right; Statistics and Try it as sit to its left.

### Notifications (bell)
- Submitter pictures on each notice, cleaner layout.
- Staff are notified only of cabinet directives and of directives handed to them, not every personal directive.

### Directives
- Opens on Mine, even when it is 0.
- "Needs a new character": a big dead picture (rule 8) with the available spare characters suggested below.

### News
- Remove the notice about people needing a Gavelling account (everyone here has one).

### Map
- Tools: one way to do each thing; country selected by default, region as a filter; remove Draw area and Give land.
- No default owner.
- Remove the hint line under the tools; the map starts slightly overlapping just below the tool bar (bigger map).
- See the map as: icons, not names.
- The unsent-changes bar: "Make changes" and "Undo all changes", fitted cleanly.

### Characters
- Backroomer shown as their picture, easy to change.
- No guide line here.
- Picture much bigger, no card rectangle: just the picture with the name.
- Hover: stats slide in beside it (directives sent, average word count, frontroom speaking time).
- A cemetery: every gone character (dead, missing, arrested) in one place for the whole crisis.

### Resources
- Remove the counts strip.
- Cabinets as columns.
- Templates add one resource at a time, not bundles.
- Rework "Names and measures" as a clear board.

### History
- Export becomes its own tab: everything (directives, press news, troop movements, borders and the rest).
- Chronological in one column.

### Settings
- Full redo: easy to read and skim.

### Staff
- Full redo for a nicer design.

### Setup
- Step 1: picture can be changed; one centred column on a slight backdrop.
- Step 2 (map): no quick starts; remove the duplicate "Map / Pick the map" header and useless text; nicer custom map option; fits one screen. Base maps: countries missing in some years (the United States in 1815, holes in Russia that look like lakes); Palestine and Taiwan drawn accurately.
- Step 3 (characters): not in step with the conference's committees; a crisis may have ONE cabinet; add "Add a committee" here.
- Step 5 (team): chairs are divided by cabinet. Press does not belong in the team: crisis press is the conference's own press (its press committee), not allocated here; redo the press and crisis connection.

### Not reviewed yet (round 2)
Directive opened, character opened, Staff top, Meetings and Messages (need data), and every backroom, chair, delegate and press screen.
