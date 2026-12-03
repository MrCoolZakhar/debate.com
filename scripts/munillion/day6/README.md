# MUNillion game 6 (2 Dec 2026)

Seeded late on the morning of 2 Dec 2026 (the game was not ready at 06:00 UTC), with execute_sql, in this order:
`seed-0.sql` (the game row), `seed-1.sql` to `seed-4.sql`, `seed-5a/b/c.sql`, `seed-7.sql` (all written by `build_sql.py`), then `6-us-conference.sql`.

Owner's lineup (2 Dec 2026): questions 3 and 4 swapped from the first draft, and "UNESCO World Heritage Site" chosen for question 5 instead of the treaty question (too hard).

1. Country with 5 letters or fewer (from `../bank/`)
2. Official language of a UN member state (drafted by a Sonnet agent)
3. Award you could win at a MUN conference (drafted by a Sonnet agent, MUN question)
4. City that hosts a UN headquarters (from `../bank/`, the city question)
5. UNESCO World Heritage Site: `unesco_build.py` builds it from Wikidata (P757 World Heritage ID; UNESCO's own site blocks scripts),
   one answer per site, the delisted Dresden, Liverpool and Arabian Oryx left out as wrong notes. Famous landmarks inside a site
   are aliases of that site (Eiffel Tower is Paris, Banks of the Seine; Colosseum is the Historic Centre of Rome; Big Ben is
   Westminster). Gavel: Struve Geodetic Arc.
6. MUN conference held in the United States (from the conferences table, the Europe version of game 5 adapted). Gavel: ODUMUNC.
7. Country with a monarch as head of state (42 UN members, the 15 Commonwealth realms included). Gavel: Solomon Islands.

Publish with: `select munillion_admin_publish(6, true);`

Fixed live at about 08:00 UTC: the Europe script's "remove Harvard from the name" rule had named HMUN Boston "Model United Nations"
(10 points for typing the activity) and HNMUN "National Model United Nations" (NMUN's name). Renamed both with their Harvard names,
moved NMUN / National Model UN to NMUN New York, and added a wrong note for "Model United Nations", "Model UN" and "MUN". The
3 plays already scored on "Model United Nations" kept their points (owner). The strip is removed from `6-us-conference.sql`.

Fixed live at about 15:30 UTC (owner): "Harvard" was refused 48 times on question 6 by the "is a university" wrong note, although
both Harvard conferences score 10. "Harvard", "MUN Harvard", "MUNHarvard" and "University of Harvard" are now aliases of Harvard
Model United Nations (10), "Harvard" is out of that note, and the 17 plays that had scored 0 on the question after typing one of
them were lifted to 10 and settled. Players who were refused and then gave another right answer already had 10 or more.

Then (owner, same afternoon) every university in that note whose conference is on the list counts as that conference: Yale (YMUN,
30), MIT (MITMUNC, 85), Princeton (PMUNC, 60), Columbia (CMUNCE, 85), Cornell (CMUNC, 60), Dartmouth (DartMUN, 60), Brown (BUSUN, 60),
UChicago / University of Chicago (MUNUC, 30, the lower of its two), UCLA (BruinMUN, 60), Stanford (SMUNC, 85), Stanford University
(SUMUN, 85), Berkeley / UC Berkeley (BMUN, 85). 12 plays that had named one of them and ended lower were lifted to its tier and settled.
Georgetown and Penn keep the "is a university" note: neither has a conference on today's list. "Chicago" alone stays a city.

Then (owner, about 17:00 UTC) the "Did you mean" suggestions on list questions were tightened after Toronto was offered as
Turin: same first letter and at most 1 wrong letter (2 from 9 letters), and a word that is itself an answer anywhere in
MUNillion is never turned into something else. Every suggestion shown is now logged in `munillion_suggestions`. SQL and the
reasons: `../suggestions-tighten.sql` (migration `munillion_suggestions_tighten`).
