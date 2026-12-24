---
paths:
  - "src/app/crisis/**"
  - "src/lib/crisis/**"
  - "src/components/crisisRoom/**"
  - "src/app/manage/*/crisis/**"
  - "docs/crisis/**"
---

# Gavelling Crisis

Public launch 24 Dec 2026. Read `docs/crisis/README.md`, and the newest part of `docs/crisis/decisions.md` (it is at the end), before changing anything. Peter's decisions there are rules.

- Every dashboard (Command, backroom, front room, delegate home) fits ONE screen and never scrolls; cards scroll inside themselves. Phones may scroll.
- Directive cards: the title first and biggest, the character under it. Quick actions are pop-ups, not page jumps.
- More red than the rest of Gavelling, never bland. The status that matters sits at the very top.
- Reuse the live room's pieces (chat, console). When one role's flow changes, change every role it touches in the same round.
- A crisis stays one conference committee with one live room. The crisis layer never writes the room's settings, phase or clocks.
- Database: run the exact write a new trigger fires on in a rolled-back transaction first. `crisis_ping` goes only on tables with a `crisis_id`. A delegate's screen reads only that delegate's rows. If a crisis is live, ship the change switched off.
- Every applied change is recorded in `docs/crisis/sql/`. The demo resets from a stored copy: retake it after a deliberate demo change.
- Price: free until 24 Feb 2027, then 2 credits per delegate per day, read from the database.
- **The ways in** (Christian, 24 Dec 2026): "Start crisis" beside "Start committee" on /sessions opens `/crisis?start=1`, which asks which conference it is for (`landing/StartCrisis.tsx`) and opens its Crisis Set-Up page. Creating a committee of the type Crisis turns the editor's pop-up into "Now Set Up the Crisis" (`components/manage/CrisisNextStep.tsx`): pressed, never automatic. A room code goes through /join like any other.
