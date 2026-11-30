# MUNillion game 5 (1 Dec 2026)

Seeded unpublished on 30 Nov 2026 with execute_sql:
- `seed.sql` (from `build_sql.py`): questions 1 to 5 and 7 from the JSON files here. 1, 3 and 7 are written by `countries_build.py`
  (aliases from earlier games in `country-aliases.json`); 2 and 4 were drafted by Sonnet agents and reviewed.
- Question 5 "Name a MUN committee that is not part of the UN" (owner, 30 Nov 2026, replacing the international organisation
  question, now in `../bank/non-un-organisation.json`): `committees_build.py` writes `5-non-un-committee.json` from game 1's
  committee answers and pick counts plus the committee names on Gavelling; `build_replace.py` writes `replace-5.sql`.
- `6-europe-conference.sql`: question 6, answers straight from Gavelling's public conferences in Europe (counted generously:
  UK, Switzerland, Norway, the Balkans, Ukraine, Russia, Türkiye, the Caucasus), plus a wrong note for every conference outside
  Europe. Replaced the EU version on 30 Nov 2026 (owner: Europe is broader); rerunnable while the game is unpublished.

Order follows the game 4 lesson: the friendliest list first (Africa), light questions at 3 and 4, the trap list last (landlocked).

Publish with: `select munillion_admin_publish(5, true);`
