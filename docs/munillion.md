# MUNillion (/munillion)

The daily MUN trivia game (owner, 26 Nov 2026). It's modelled on Krillion's mechanic: 7 prompts a day, 30 seconds each, and rarer correct answers score more. The art, name and look are our own: an ivory pixel hall where a delegate's hand raises a placard showing the score.

## How it works

- **Scores are preset by Gavelling.** They are never computed from what players answer. Peter reviews every list at `/admin/munillion` before a game is published.
  - 100 The Gavel: exactly one answer per question, enforced by a unique index.
  - 85 Best Delegate.
  - 60 Outstanding Delegate.
  - 30 Honourable Mention.
  - 10 Participation Certificate.
  - 0 Absent: wrong, passed or out of time.
- **Only the MUN conference question is dynamic.**
  - Every public, non-test conference counts (`is_public`, status `public`, not `conference_is_test`), and so do public Gavelling listings.
  - It scores the question's `default_tier`, or an override row in `munillion_answers` (whose `link_slug` gives the page it links to).
  - Blocked conferences (`gavelling_listing_blocklist`) never count, are never shown and are never reported.
- **Autocorrect, like Krillion** (owner, 26 Nov 2026).
  - A near miss is not scored. `munillion_answer` answers `status: 'suggest'` with the answer it thinks you meant, the page fills the box with it ("Vogue magazin" becomes "Vogue"), and submitting again confirms, because that's an exact match.
  - It catches four kinds of near miss: the start of an answer (4 letters or more), an answer followed by extra words, one typo (two for 10 letters or more), and two neighbouring letters swapped. A tie goes to the longer answer (`_munillion_suggest_list`).
  - Conferences are corrected against `munillion_conf_index` (`_munillion_suggest_conf`).
- **Lenient autocorrect** (owner, 26 Nov 2026, migration `munillion_lenient_autocorrect`).
  - Accepted straight away: the same word with another ending ("condemning" counts as Condemns) or with a leading "strongly", "further", "also" and so on (`_munillion_match_lenient`).
  - Offered as a suggestion: anything about 60% similar (`_munillion_sim`: typos, swaps, part of an answer, an answer inside what was typed, initials such as "icj").
  - For conferences, the first word of an acronym ("HMUN") finds the conference.
  - Game 1's operative clause list was expanded to about 200 openers.
- **The look on screen** (same day).
  - One screen on every device (100dvh, less the 62px mobile tab bar), with the top bar floating over the hall.
  - The hand sits behind every panel, dimmed. After each answer it grows with the total (0.85 times at zero up to about 4 times at 700), fast then slowing, swaying side to side. The Gavel spins it.
  - Pixel bursts, a screen shake for 85 and up, and a flash for The Gavel.
  - The scoreboard sits in a panel on the right from 1340px (a pop-up below that).
  - Chiptune sounds synthesised in the browser (`src/app/munillion/_game/sound.ts`, with a mute switch remembered on the device).
- **Suspense, slurs and adding conferences** (owner, 27 Nov 2026).
  - After an answer a marker climbs the award ladder with ticks and dings and the placard grows with it, and the score shows only once it stops (phase `growing` in `MunillionGame.tsx`).
  - Anything that isn't exactly an answer or alias gets "Did you mean ...?" rather than being accepted silently. Partial matches count only as whole words, and conference names are compared without generic words like "youth", "international" or "MUN" (`_munillion_conf_core`).
  - Slurs and obscenities are refused, never saved and never emailed (`_munillion_is_blocked_text`). The page masks them on the placard (`src/lib/munillionProfanity.ts`). Change both together.
  - A conference that isn't on Gavelling gets a pop-up after the question ("Add now" or "Add later", both open /conferences/new), plus "Add <name> to Gavelling" on the end screen. Every click is recorded in `munillion_conf_adds` (`munillion_conf_add`, at most 20 per player a day).
- **Conference index.** Conference names are normalised once into `munillion_conf_index`, rebuilt hourly at :07 by cron `munillion-conf-index` (`_munillion_conf_index_refresh`, about 7 s of database time a run), so a new conference counts within the hour (owner, 28 Nov 2026: every 10 minutes was more database time than every answer together). Matching an answer reads the index: about 12 ms, against 6 s before.
- **The reveal returns every answer.** For the conference question that means every indexed conference, at the default score, each with a link. The page shows one row per round that opens into score filters, a search box and the full list.
- **Unrecognised answers** are saved in `munillion_misses`, for every question. You can retry while the clock runs, up to 25 tries.
- **New-conference email.** When 3 different players type the same conference that isn't on Gavelling, one email goes to info@gavelling.com (`_munillion_conf_alert`): once per name, at most 10 a day.
- **The clock lives in the database.** `munillion_open` stamps `opened_at`, and an answer more than `seconds + 3` after it is Absent. A reload never resets a question.
- **Players.** A player is `u:<user id>` when signed in, otherwise `d:<sha256 of the browser token>` (`localStorage gavelling-munillion-token`). Signing in moves the browser's plays onto the account (`_munillion_claim`, run inside `munillion_today` and `munillion_history`).
- **Today's game** is the newest published game dated today or earlier. The game day switches at **06:00 UTC** (owner, 27 Nov 2026: later than midnight so more time zones get a full day): `_munillion_game_day()`, mirrored by `SWITCH_HOUR_UTC` in `MunillionGame.tsx`; change both together. The streak is the number of consecutive published games finished, counted back from the newest.
- **The answer key** is only returned by `munillion_reveal` once the player has finished.
- **Answer lists are stored** (23 Dec 2026, `scratch-munillion-stored-lists.sql`): `munillion_question_cache` keeps each non-competitive question's list, and triggers on the answers, questions and conference index throw it away when any of them changes. Scores, tiers and competitive games are untouched.
- **The preview is open to anyone** (owner, 26 Nov 2026: not behind a staff account). `/munillion?preview=1` plays the newest game, published or not, signed in or not. `munillion_reset_preview_play` lets anyone clear their own play of an unpublished game to try again (migration `munillion_open_preview`). A preview play counts as that player's real play once the game is published.

## Game 2 additions (owner, 27 Nov 2026, migration `munillion_day2_features`)

- **Auto-add.** A list question with `auto_add_after` set (game 2's points and motions: 5) adds an answer typed by more than that many different players at 85, if it matches `auto_add_pattern`. The player who crosses the line scores it at once, earlier players' 0 on that question is re-scored, and info@gavelling.com gets one email (`_munillion_auto_add`). Added rows have `auto_added = true`; remove a wrong one in /admin/munillion.
- **Suggest-only aliases.** `munillion_answers.suggest_aliases` are never accepted as typed, only offered as "Did you mean". Game 2's committee-without-E question uses them so a full name with an E (Security Council) suggests its E-free acronym (UNSC).
- **Country-limited conference questions.** `conf_countries` limits a conference question to those countries (from `conferences.country`, copied into `munillion_conf_index.country`), and `conf_country_tiers` gives a tier per country. A real conference elsewhere answers `reason: 'wrong_country'`, and the page says where it is.
- **Source notes.** `source_note` / `source_url` on a question are returned once the question is over (`correct`, `late`, `skipped`, `done`) and in the reveal. The page shows them as a line under the answers in the reveal.
- **Flags** (owner, 28 Nov 2026). An answer that is a country or belongs to one carries `munillion_answers.country` (a president's country, a Middle East country); a conference's comes from `munillion_conf_index.country`. The page draws a round flag (round since 29 Dec 2026; `src/app/munillion/_game/Flag.tsx`) on the result card, in the reveal and on your own answer, and a conference names its host country.
- **Score spread** (owner, 28 Nov 2026: game 2 was too harsh). Per question aim for about 3 Participation Certificates, 5 Honourable Mentions, the rest Outstanding Delegate and mostly Best Delegate, and one Gavel.
- **Source notes show only in the reveal**, below the answers, never on the result card.
- **Wrong-answer notes** (owner, 28 Nov 2026, migration `munillion_wrong_notes`). `munillion_wrong_notes` holds known wrong answers per question with the reason ("Lawrence Wong is a prime minister, not a president", "Waterloo was a battle, not a war", "Indonesia is a country, not a conference", "Israel joined in 1949"). `typed` is matched like an answer (`keys`, filled by trigger); `pattern` is a regex on what was typed, with `{x}` in the message for the typed text (game 2: "Battle of ..." on the war question, any E on the committee question). `munillion_answer` answers `reason: 'explained'` with `message` after an exact answer and wrong_country, before a "Did you mean"; it is recorded as a miss and never auto-added. The page shows the message under the field. Write notes for the top misses when seeding a game; never write one for an answer that counts.
- **Game 2 lists** were researched on 27 Nov 2026: presidents (verified against news to 27 Nov 2026), points and motions from published ROPs, about 440 wars, the UN M49 Western Asia region plus Egypt and Iran, UN admission dates, and UN World Population Prospects 2024 for countries over 100 million people.

## Where things live

- **Database:** `scratch-munillion.sql`, the record of what's applied. Migrations: `munillion_core`, `munillion_seed_game_1`, `munillion_blocklist_names`, `munillion_open_preview`, `munillion_autocorrect_and_full_reveal`, `munillion_conf_index`, `munillion_autocorrect_swaps` and `munillion_autocorrect_ties`. They were applied from Claude Code with Peter's one-off approval on 26 Nov 2026.
- **Tables:** `munillion_games`, `_questions`, `_answers`, `_plays`, `_play_answers`, `_misses` and `_miss_alerts`. RLS is on with no policies, so tables are only reached through the functions.
- **Client:**
  - `src/lib/munillion.ts`: calls, tiers and the token.
  - `src/components/munillion/PixelArt.tsx`: tier icons and the desk scene.
  - Phones, before the first question (Peter, 22 Dec 2026, Round 4): `.is-door` in `_game/styles.ts` turns the opening screen into a rounded picture with one gold button, and three homepage conferences (`fetchReadyConferences`, read once an hour) sit under it. From the first question on it is the full pixel screen as before.
  - `src/app/munillion/*`: the page (game code in `_game/`). It loads the Press Start 2P and VT323 fonts. The background is `public/games/munillion-hall.webp`, a pixel-art General Assembly hall generated in Canva on 26 Nov 2026.
  - `src/app/account/games`: the profile Games tab.
  - `src/app/admin/munillion`: the review page.
- **Answer lists for game 1:** `scripts/munillion/day1/*.json`. The seed is `seed.json`.
- **Game 3 (29 Nov 2026):** `scripts/munillion/day3/*.json`, built into `seed.sql` by `build_sql.py`. Old conferences (first held in 2005 or earlier), NATO, years with fewer than 20 UNSC resolutions (each other year has a note with its count), SDGs by name, historical dictators (leaders still in power get a note), countries bordering Russia (land or sea) and MUN staff positions (auto-add after 5 players).

## Building a Game

These rules hold for every game, whoever builds it (Christian, 5 Dec 2026). Peter runs MUNillion and builds most games.

### Games are permanent

A "play past games" feature is coming, so every game must stay correct for good. A fix to an old game means re-checking its answers and re-scoring its plays, which is the chat's Supabase work.

### Hints in brackets

A prompt a player could misread gets a short example in brackets, and the example is always one of that question's 10-point answers (owner, 5 Dec 2026). "Name a desert (like the Sahara)": without the hint, players typed tres leches for "dessert".

### Exhaustive lists

Closed sets (countries, SDGs, presidents, rivers) are complete, with every other spelling, local name and abbreviation as an alias. Broad questions (things you wear, things you can raise) are ideated through the whole space, region by region, including local and cultural items from every continent (barong tagalog, kente, hanbok, ao dai). A correct answer a player is refused is a bug.

### Abbreviations are aliases

An abbreviation is an alias of its answer, never a separate answer: "Unmod" is an alias of the motion answer, "POPI" of the point of parliamentary inquiry. An alias keeps its answer's tier.

### Tier spread scales with the answers

Owner, 5 Dec 2026. A small closed set has about 3 answers at 10 and about 5 at 30. A question with thousands of possible answers has about 6 to 8 common ones at 10 and 12 to 15 at 30. The rest are 60 or 85, with exactly one 100.

### Crude answers only when truly correct

A crude or sexual answer is accepted only when it is a genuinely correct answer to the question, which very few questions allow. Joke answers that are not really correct are never added. Slurs are always banned. Crowd auto-add skips `munillion_blocked_terms`, `munillion_rejected_answers` and `text_has_slur()`. Removing an auto-added answer records it as rejected, so the crowd cannot add it again.

### Auto-add only on taste questions

Owner, 5 Dec 2026. The 5-player crowd rule must never add a clearly wrong answer: 5 people misreading "Name a desert" must never make Tres Leches an answer. `auto_add_after` is set only on open questions where any sensible item counts (things you wear, things you can raise). It is never set on a fact question, where an answer is simply right or wrong.

### Competitive games

The competitive games are game 8 (gift 4, 4 Dec 2026) and game 20 (gift 16, round 2, 16 Dec 2026). Every prize kind must be allowed by the `munillion_prizes` CHECK before the award cron runs. A competitive game is hidden from ?preview=1 until its day for everyone except platform admins. The winner pop-up remembers "no prize" per account in the browser: when a new competitive game is scheduled, change `NONE_KEY` in `src/components/munillion/CompetitivePrizeGate.tsx`. Game 8's award failed at 06:10 UTC on 5 Dec 2026 because unlimited_365 and unlimited_90 were missing.

### Specific answers are answers of their own

Christian, 5 Dec 2026. When a broad answer counts, every specific thing inside it also counts, each as its own answer and never as a spelling of the broad one. For "something you can raise": "a motion" is about 30, well-known motions (moderated caucus, unmoderated caucus, consultation of the whole) about 60, and lesser-known ones (round robin, tour de table) 85.

### Aliases are only other ways of writing the same answer

Abbreviations, misspellings and other-language names auto-correct to the answer: "Unmod" becomes "Unmoderated caucus", "POPI" becomes "Point of parliamentary inquiry". A different thing is never an alias; it is either its own answer or not an answer.

### The Gavel (100) has a story

On a question with many answers, the 100-point answer is one with a fun fact behind it ("avuncular" for words containing "un"), and its note tells the story in one line. On a question with few answers, it can simply be the one players are least likely to think of.

### Other languages auto-correct

Another language's name or spelling of an accepted answer is an alias of that answer, so it auto-corrects to the English answer: Irak and Tchad for Iraq and Chad, Ostsee for the Baltic Sea. The game is in English, so other-language words are not separate answers, except food, official names and things with no English equivalent.

### Questions that change over time carry a date

A question whose answers change over time says "as of <the game's date>" or "passed by <date>" in its prompt ("Name a UN Security Council resolution by its number (passed by 30 Nov 2026)", "Name a current president as of 28 Nov 2026"), so a replay never counts an answer that only became true later.

### Competitive games are locked

A competitive game (games 8 and 20) is never changed or rescored after it is awarded. In "play past games" it will be shown as a red competitive day that cannot be played again.

### The checklist for each question

- (a) The prompt cannot be misread, or it has its bracket hint.
- (b) Every answer is factually right for the prompt.
- (c) Every alternative spelling, local name and abbreviation is an alias.
- (d) The list is complete for a closed set and exhaustive for a broad one.
- (e) The tier spread fits the size of the answer space.
- (f) There is exactly one 100.
- (g) There are wrong-answer notes for the obvious traps.
- (h) Auto-add is on only for an open taste question, never for a fact question.

### After a game has been played

Read its `munillion_misses` grouped by `norm_key`, with the number of distinct players, and accept every correct miss as an answer or an alias.

### The site-wide name ban

`site_banned_terms` and `text_has_slur()` refuse slurs in conference names, acronyms and slugs, committee names, profile display names and advent gavel names (trigger `aa_block_slur_names`, error `name_not_allowed`, which `friendlyError` turns into a plain sentence). MUNillion crowd answers use the same check.

## Adding a game

Insert a `munillion_games` row with the next `number` and an unused `game_date`, plus its 7 questions and their answers. Do this through the chat's Supabase work, following the seed pattern in `munillion_seed_game_1`. Then review it in `/admin/munillion`, play it with `/munillion?preview=1`, and publish.

## Standing Rules (moved from CLAUDE.md, 22 Dec 2026)

- **Games are permanent.** A "play past games" feature is coming, so every game must stay correct for good. A fix to an old game means re-checking its answers and re-scoring its plays (the chat's Supabase work). Read `docs/munillion.md` ("Building a Game") before building or changing a game.
- **Hints in brackets** (owner, 5 Dec 2026): a prompt a player could misread gets a short example in brackets, and the example is always one of that question's 10-point answers ("Name a desert (like the Sahara)": players typed tres leches for "dessert").
- **Exhaustive lists**: closed sets (countries, SDGs, presidents, rivers) are complete, with other spellings, local names and abbreviations as aliases. Broad questions (things you wear, things you can raise) are ideated through the whole space, region by region, including local and cultural items from every continent (barong tagalog, kente, hanbok, ao dai). A correct answer a player is refused is a bug.
- **Abbreviations are aliases, never separate answers** ("Unmod" is an alias of the motion answer, "POPI" of the point of parliamentary inquiry). An alias keeps its answer's tier.
- **Tier spread scales with the answers** (owner, 5 Dec 2026): a small closed set has about 3 answers at 10 and about 5 at 30. A question with thousands of possible answers has about 6 to 8 common ones at 10 and 12 to 15 at 30. The rest are 60 or 85, with exactly one 100.
- **Crude answers only when truly correct**: a crude or sexual answer is accepted only when it is a genuinely correct answer to the question, which very few questions allow. Joke answers that are not really correct are never added. Slurs are always banned. Crowd auto-add skips `munillion_blocked_terms`, `munillion_rejected_answers` and `text_has_slur()`. Removing an auto-added answer records it as rejected so the crowd cannot add it again.
- **Auto-add only on taste questions** (owner, 5 Dec 2026): the 5-player crowd rule must never add a clearly wrong answer (5 people misreading "Name a desert" must never make Tres Leches an answer). `auto_add_after` is set only on open questions where any sensible item counts (things you wear, things you can raise). It is never set on a fact question, where an answer is simply right or wrong.
- **Competitive games**: every prize kind must be allowed by the `munillion_prizes` CHECK before the award cron runs. Game 8's award failed at 06:10 UTC on 5 Dec because unlimited_365 and unlimited_90 were missing.
- **Specific answers are answers of their own** (Christian, 5 Dec 2026): when a broad answer counts, every specific thing inside it also counts, each as its own answer and never as a spelling of the broad one. For "something you can raise": "a motion" is about 30, well-known motions (moderated caucus, unmoderated caucus, consultation of the whole) about 60, and lesser-known ones (round robin, tour de table) 85.
- **Aliases are only other ways of writing the same answer**: abbreviations, misspellings and other-language names auto-correct to the answer ("Unmod" becomes "Unmoderated caucus", "POPI" becomes "Point of parliamentary inquiry"). A different thing is never an alias.
- **The Gavel (100) has a story**: on a question with many answers, the 100-point answer is one with a fun fact behind it ("avuncular" for words containing "un"), and its note tells the story in one line. On a question with few answers, it can simply be the one players are least likely to think of.
- **Other languages auto-correct**: another language's name or spelling of an accepted answer is an alias of that answer, so it auto-corrects to the English answer (Irak and Tchad for Iraq and Chad, Ostsee for the Baltic Sea). The game is in English, so other-language words are not separate answers, except food, official names and things with no English equivalent.
- **Questions that change over time carry a date**: a question whose answers change over time says "as of <the game's date>" or "passed by <date>" in its prompt ("Name a UN Security Council resolution by its number (passed by 30 Nov 2026)", "Name a current president as of 28 Nov 2026"), so a replay never counts a later answer.
- **Competitive games are locked**: a competitive game (games 8 and 20) is never changed or rescored after it is awarded, and will be shown as a red competitive day that cannot be played again.
