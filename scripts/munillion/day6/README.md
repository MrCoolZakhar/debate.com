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
