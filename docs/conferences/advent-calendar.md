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

- Everyone, signed in or not (owner, 3 Dec 2026), on the first page of the day (this device's date), 1 to 24 December 2026. Signed out: the calendar shows with no doors opened, and pressing an open door closes it and opens the sign-up pop-up ("Sign Up to Scratch Your Card"); once the account exists the calendar opens again for it and they scratch for real. Nothing is drawn before sign-up, because the draw and the grant are one database call tied to the account (so a signed-out visitor can never reroll by clearing the browser).
- Once per browser and account per day (`gv-advent-shown-2026-<day>:<uid>`, or `:anon` signed out, stamped when it opens), and not at all when today's door was already opened on another device (`advent_my_days`). MUNillion (`/munillion`, `/games` redirects there) has its own stamp (`<uid>:games` / `anon:games`), so it shows there once a day while today's door is unopened even after it was closed elsewhere; it never opens while a question is in play (the `mn-playing` class on the page).
- It waits for the sign-up gates (`useBasicsGateBlocking`). While it decides it publishes `checking`, and once open `took`, which lasts for the rest of the page visit (`setAdventGateStatus`, `src/lib/basicsGateState.ts`). Every pop-up gate after it (credits welcome, set-up reminder, "Your room is live", crisis gift, sale, allocation reveal, review ask, the wizard's existing-conference prompt) reads `usePopupGatesBlocking()` and stays closed. The creation wizard's create and MUNillion's save still read `useBasicsGateBlocking()`, so the calendar never holds them.
- A failed read (or the SQL not applied) shows nothing and holds nothing; a read slower than 8 s gives up.
- Never on the `isLiveRoomsExcludedPath` paths, `/crisis` or `/admin`.
- The gift button beside the credits opens it any time, on any page with the top bar; that open also stamps the day as shown.
- `?advent_preview=1` opens it with a made-up draw at the real odds that grants nothing (signed in or not); `?advent_preview=gavel` (any prize key) or `=none` forces the card.

## The card and the odds

Six squares, exactly four different symbols on every card. A win is three of the prize's symbol plus three different others; a loss is two pairs and two singles, so no symbol appears three times. The pairs on a loss are picked by weight (free MUNs for a year 6, gavel 5, $50 voucher 3, $10 voucher 1.5, Unlimited 1.5, credits 1): two free MUNs for a year or two gavels show often as near misses and the third never comes (owner, 1 Dec 2026; applied as migration `advent_near_miss_cards`; measured over 10,000 losing cards: two free MUNs for a year on 65%, two gavels on 60%). The database draws the prize, builds the squares and grants the prize in ONE call (`advent_open_day`); the browser only reveals it.

The odds stay as they are in `advent_open_day`. Caps (owner, 2 Dec 2026): per day in `advent_prize_caps` (`day` null = every day) and for the whole calendar in `advent_prize_totals`. Per day: 15 x 1 credit, 5 x 3 credits, 5 x 1 month of Unlimited, and at most 1 of each voucher and 1 gavel. In the whole calendar: 5 x $10 voucher, 3 x $50 voucher, 2 gavels, and free MUNs for a year 0 until the owners decide what it means. Doors 1 and 2 give no vouchers, gavel or free MUNs for a year. A draw over a cap is a losing card. Door 1 opens on any day as the starter card (`advent_open_day` accepts door 1 on any calendar day; the calendar focuses it, tags it START HERE and, after it, offers today's door from the result). The terms name no per-prize numbers, only that limits exist and change by day.

The "1 free MUN" prize became the two vouchers (owner, 1 Dec 2026, migration `advent_conference_vouchers`). Vouchers and Free MUNs for a year pay only the winner's own delegate fee at conferences hosted on Gavelling (applications and payments on Gavelling, never an "Added by Gavelling" listing), anywhere in the world; never a conference the winner organises or works on; vouchers until 31 Dec 2027; Free MUNs for a year 12 months from confirming, up to 12 conferences, confirmed by 31 Jan 2027; winners reply within 30 days; gavel import duties are the winner's (owner confirmed every limit in the terms, 1 Dec 2026).

About 20% of doors win something. On doors 1 and 2 the vouchers, the gavel and the free MUNs for a year cannot be won (owner, 1 and 2 Dec 2026): they still show on the card and in the list, and a draw that lands on one is a losing card. A prize over its cap is a losing card (2 Dec 2026). Credits are a `credit_lots` grant; Unlimited is 30 days added after any running plan (the gift voucher's subscription shape). Physical prizes email the team inbox once; the team arranges them by email. A gavel winner types the name to engrave (`advent_set_gavel_name`).

"Today" is checked against the database clock: a day is accepted when it is the date somewhere on Earth (UTC-12 to UTC+14), so a changed device clock cannot open a later door. Missed doors stay closed, except door 1, the starter card (2 Dec 2026).

## Door 6: Big Discount Day (5 Dec 2026)

Door 6 (opens 6 Dec, 06:00 UTC) is kind `discount_wheel` in `advent_special_doors` (data `{"ends_at": "2026-12-24T23:59:59Z"}`; migration `advent_door6_discount_wheel`). When a signed-in person opens it, `advent_open_day` draws their discount on the server (10, 20, 30, 40, 50 or 80), stores it in `advent_discounts` and returns it as `special.pct`; opening again (and `advent_my_days`) returns the same pct. The wheel (`src/components/advent/DiscountWheelDoorCard.tsx`) never decides anything: it only lands on that pct. The discount comes off every credit purchase for the person's own account until 24 December 23:59 UTC through `credit_price_cents_for` (discounted = max(50, round(normal x (100 - pct) / 100)) cents); not Unlimited, not gift credits. When the result shows the card fires `gv-credit-discount-changed` (`announceCreditDiscountChanged`, `src/lib/advent.ts`) so the credit prices re-read the discount. "Spun" is remembered per browser and user (`localStorage gv-advent-wheel-spun:<user id>`). Previews: `?advent_preview=wheel` (30%) and `?advent_preview=wheel80`, nothing written. Never show odds, limits, caps or how many jackpots exist anywhere (owner rule, 5 Dec 2026): 80% is "JACKPOT" alone. Terms: section 11 of /terms/advent-calendar.

## Doors 12 to 17 (11 Dec 2026)

- Door 12: Ambassadors (moved from door 15, 11 Dec 2026). It keeps its card; door 12 draws the regular box door 15 drew before.
- Door 15: the Archive (not built yet; a normal scratch card until then). It takes the kraft-paper wrap door 12 had.
- Door 16: Competitive MUNillion, round 2 (game 20, 16 Dec 2026; owners, 15 Dec 2026). Same card, rules and prizes as door 4.
- Door 17: WhatsApp stickers (kind stickers, 17 Dec 2026). Peter's 30 stickers in the public bucket advent-stickers; 12 previews and one button for the whole pack. iPhones get the share sheet (save all to photos), everything else the zip. src/lib/adventStickers.ts, StickersDoorCard.tsx.
- Door 23: the word game (kind `mun_wordle`, 23 Dec 2026). MUNordle, the answer is CRISIS; guesses are kept in the browser, no prize. src/lib/munWordle.ts, MunWordleDoorCard.tsx. Preview `?advent_preview=wordle`.
- Door 24: Merry Crisis (kind `crisis_launch`, 24 Dec 2026). The Gavelling Crisis launch card, links to /crisis. MerryCrisisDoorCard.tsx. Preview `?advent_preview=crisis`.
- Conference voucher winners ($10, $30, $50) email info@gavelling.com within 30 days to claim (owner, 15 Dec 2026).

## Phone layout

On phones the card stage scrolls (the prize list sits under the card) and the result pop-up scrolls it back to the top when it opens; the header line wraps; today's plain door hides its bow so SCRATCH CARD fits (3 Dec 2026).

## Admin view

/admin → Games → Advent calendar (`src/app/admin/games/AdventPanel.tsx`) shows doors opened, people, prizes given against their caps, opens per door and every winner with email, prize, door and the gavel engraving name. One read, `admin_advent_stats()` (SECURITY DEFINER, platform admins only; migration `admin_advent_stats`, 2 Dec 2026, record `scratch-admin-advent-stats.sql`).

## Open questions for the owners

- What the later doors hold (days 2 to 24).

## Gifts 6, 8 and 14 run to the end of the calendar (Christian, 27 Dec 2026)

The credit discount (6), the credit to give away (8) and the 75% marketing sale (14) end at 06:00 UTC on 1 January 2027, with the calendar. Migration `advent_gifts_6_8_14_until_new_year`: discounts already won were extended, unsent gift credits came back, and people who opened 6 or 8 on 25 to 27 December got the real gift. Gift 15 (WorldMUN) ended on 24 December; one-day gifts stay ended.
