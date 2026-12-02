# The Gavelling Advent Calendar (December 2026)

Owner (Peter), 1 Dec 2026: a Christmas calendar is THE pop-up on the first visit of each day, and nothing else pops up that visit. 24 doors, 1 to 24 December. Opening today's door swings it open inside its own square (it never covers a neighbour), then the day's item comes out of the door and lands over the calendar. Day 1 is a scratch card; the later days' items are still to be decided (until then every door is a scratch card).

## Files

- `src/components/advent/AdventGate.tsx`: when it opens (root layout, right after NameGate).
- `src/components/advent/AdventDialog.tsx`: the calendar, the door swing, the card stage with "What You Can Win".
- `src/components/advent/ScratchCard.tsx`: the scratch card ticket, six squares under the foil (canvas). The coin cursor scratches a small ragged spot right under the pointer; the card shows what you got once EVERY square is clearly scratched (60% of the middle of each square; owner, 1 Dec 2026, replacing the 80% rule), or on Reveal all. The result is a small pop-up over the card inside the same dialog (owner's request; "See your card" hides it), so nothing scrolls. The page behind never scrolls while the calendar is open.
- `src/components/advent/AdventNavButton.tsx`: the red gift button beside the credits in the top bar (and a row in the phone menu), signed in, 1 to 24 December: opens the calendar any time (`openAdventCalendar`).
- `src/components/advent/PixelIcon.tsx`: the pixel-art prize icons (MUNillion's pixel feel).
- `src/lib/advent.ts`: prizes, the RPC wrappers, the once-a-day keys, the preview.
- `src/app/terms/advent-calendar/page.tsx`: the terms (`ADVENT_TERMS_PATH`), linked under "What You Can Win" and in the pop-up for prizes the team sends. The terms list the prizes and what each is, with no per-prize numbers (2 Dec 2026: the caps live in `advent_prize_caps` and `advent_prize_totals`). The terms never show the odds (owner, 1 Dec 2026).
- `scratch-advent-calendar.sql`: the database half. APPLIED 1 Dec 2026 (migration `advent_calendar_2026`, Peter's one-off go from Claude Code).

## When it opens

- Signed-in accounts only, on the first page of the day (this device's date), 1 to 24 December 2026.
- Once per browser and account per day (`gv-advent-shown-2026-<day>:<uid>`, stamped when it opens), and not at all when today's door was already opened on another device (`advent_my_days`).
- It waits for the sign-up gates (`useBasicsGateBlocking`). While it decides it publishes `checking`, and once open `took`, which lasts for the rest of the page visit (`setAdventGateStatus`, `src/lib/basicsGateState.ts`). Every pop-up gate after it (credits welcome, set-up reminder, "Your room is live", crisis gift, sale, allocation reveal, review ask, the wizard's existing-conference prompt) reads `usePopupGatesBlocking()` and stays closed. The creation wizard's create and MUNillion's save still read `useBasicsGateBlocking()`, so the calendar never holds them.
- A failed read (or the SQL not applied) shows nothing and holds nothing; a read slower than 8 s gives up.
- Never on the `isLiveRoomsExcludedPath` paths, `/crisis`, `/games` or `/admin`.
- The gift button beside the credits opens it any time, on any page with the top bar; that open also stamps the day as shown.
- `?advent_preview=1` opens it with a made-up draw at the real odds that grants nothing (signed in or not); `?advent_preview=gavel` (any prize key) or `=none` forces the card.

## The card and the odds

Six squares, exactly four different symbols on every card. A win is three of the prize's symbol plus three different others; a loss is two pairs and two singles, so no symbol appears three times. The pairs on a loss are picked by weight (free MUNs for a year 6, gavel 5, $50 voucher 3, $10 voucher 1.5, Unlimited 1.5, credits 1): two free MUNs for a year or two gavels show often as near misses and the third never comes (owner, 1 Dec 2026; applied as migration `advent_near_miss_cards`; measured over 10,000 losing cards: two free MUNs for a year on 65%, two gavels on 60%). The database draws the prize, builds the squares and grants the prize in ONE call (`advent_open_day`); the browser only reveals it.

The odds stay as they are in `advent_open_day`. Caps (owner, 2 Dec 2026): per day in `advent_prize_caps` (`day` null = every day) and for the whole calendar in `advent_prize_totals`. Per day: 15 x 1 credit, 5 x 3 credits, 5 x 1 month of Unlimited, and at most 1 of each voucher and 1 gavel. In the whole calendar: 5 x $10 voucher, 3 x $50 voucher, 2 gavels, and free MUNs for a year 0 until the owners decide what it means. Doors 1 and 2 give no vouchers, gavel or free MUNs for a year. A draw over a cap is a losing card. Door 1 opens on any day as the starter card (`advent_open_day` accepts door 1 on any calendar day; the calendar focuses it, tags it START HERE and, after it, offers today's door from the result). The terms name no per-prize numbers, only that limits exist and change by day.

The "1 free MUN" prize became the two vouchers (owner, 1 Dec 2026, migration `advent_conference_vouchers`). Vouchers and Free MUNs for a year pay only the winner's own delegate fee at conferences hosted on Gavelling (applications and payments on Gavelling, never an "Added by Gavelling" listing), anywhere in the world; never a conference the winner organises or works on; vouchers until 31 Dec 2027; Free MUNs for a year 12 months from confirming, up to 12 conferences, confirmed by 31 Jan 2027; winners reply within 30 days; gavel import duties are the winner's (owner confirmed every limit in the terms, 1 Dec 2026).

About 20% of doors win something. On doors 1 and 2 the vouchers, the gavel and the free MUNs for a year cannot be won (owner, 1 and 2 Dec 2026): they still show on the card and in the list, and a draw that lands on one is a losing card. A prize over its cap is a losing card (2 Dec 2026). Credits are a `credit_lots` grant; Unlimited is 30 days added after any running plan (the gift voucher's subscription shape). Physical prizes email the team inbox once; the team arranges them by email. A gavel winner types the name to engrave (`advent_set_gavel_name`).

"Today" is checked against the database clock: a day is accepted when it is the date somewhere on Earth (UTC-12 to UTC+14), so a changed device clock cannot open a later door. Missed doors stay closed, except door 1, the starter card (2 Dec 2026).

## Open questions for the owners

- What the later doors hold (days 2 to 24).
- Whether signed-out visitors should see the calendar too (today they do not).
