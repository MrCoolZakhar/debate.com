# MUNillion game 7 (3 Dec 2026)

Drafted by Claude in the night of 2 to 3 Dec 2026 after game 6's drop-off (first-time players, mostly Krillion searchers
from Google, finished 65% against the usual 80%; returning players 90%). The aim: easier for new players, never two
hard questions in a row, one MUN-jargon question, the conference question worldwide instead of one region.

Seeded with execute_sql, in this order: `seed-0.sql` (the game row), `seed-1.sql` to `seed-5.sql`, `seed-7.sql`
(all written by `build_sql.py` from the JSON files), then `6-conference.sql`. `q1_build.py` writes `1-asia.json`.

1. Country in Asia (UN M49 Asia plus Russia and Egypt). Gavel: Kuwait.
2. Sport at the Olympic Games (Paris 2024, Milan Cortina 2026, LA 2028; disciplines count). Gavel: Nordic combined.
3. Credible source you could cite in a position paper (news only when Wikipedia's Perennial sources list rates it
   generally reliable; Wikipedia, AI chatbots, social media and deprecated outlets are wrong notes). Gavel: UN Digital Library.
4. Country with an animal on its flag (from `../bank/`). Gavel: Paraguay.
5. Ocean or sea (seas, IHO gulfs and bays, lakes called seas; straits get a note). Gavel: Sea of Marmara.
6. MUN conference with 500 or more delegates (owner, 3 Dec 2026, replacing a plain "Name a MUN conference", which game 1
   asked): 158 conferences by conferences.expected_delegates, worldwide; every smaller conference gets a note with its
   expected size. Universities count as their conference. Gavel: VMUN. Fixed by hand after seeding: "The European
   INTERNATIONAL UNITED NATION" shown as EIUN.
7. International organisation that is not part of the UN (from `../bank/`). Owner does not like it: to be replaced.

Publish with a direct update of munillion_games (execute_sql is not admin, so munillion_admin_publish answers not_admin).
