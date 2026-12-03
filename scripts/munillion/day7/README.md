# MUNillion game 7 (3 Dec 2026)

Drafted by Claude in the night of 2 to 3 Dec 2026 after game 6's drop-off (first-time players, mostly Krillion searchers
from Google, finished 65% against the usual 80%; returning players 90%). The aim: easier for new players, never two
hard questions in a row, one MUN-jargon question, the conference question worldwide instead of one region.

Seeded with execute_sql, in this order: `seed-0.sql` (the game row), `seed-1.sql` to `seed-5.sql`, `seed-7.sql`
(all written by `build_sql.py` from the JSON files), then `6-conference.sql`. Each JSON seed deletes its position first, so it can be rerun while the game is unpublished. `q1_build.py` writes `5-asia.json`.

1. Ocean or sea (seas, IHO gulfs and bays, lakes called seas; straits get a note). Gavel: Sea of Marmara. Moved from 5 to 1 and the Asia question from 1 to 5 (owner, 3 Dec 2026).
2. Spy agency (owner's pick, 3 Dec 2026, replacing "international organisation not part of the UN", which he did not like):
   139 real intelligence services, current and historical; fictional agencies, police and special forces get notes. Gavel: AIVD.
3. Credible source you could cite in a position paper (news only when Wikipedia's Perennial sources list rates it
   generally reliable; Wikipedia, AI chatbots, social media and deprecated outlets are wrong notes). Gavel: UN Digital Library.
4. Country with an animal on its flag (from `../bank/`). Gavel: Paraguay.
5. Country in Asia (UN M49 Asia plus Russia and Egypt). Gavel: Kuwait.
6. MUN conference with 500 or more delegates (owner, 3 Dec 2026, replacing a plain "Name a MUN conference", which game 1
   asked): 158 conferences by conferences.expected_delegates, worldwide; every smaller conference gets a note with its
   expected size. Universities count as their conference. Gavel: VMUN. Fixed by hand after seeding: "The European
   INTERNATIONAL UNITED NATION" shown as EIUN.
7. Sport at the Olympic Games (Paris 2024, Milan Cortina 2026, LA 2028; disciplines count). Gavel: Nordic combined. Moved from 2 to 7 and the spy agency from 7 to 2 (owner, 3 Dec 2026).

Publish with a direct update of munillion_games (execute_sql is not admin, so munillion_admin_publish answers not_admin).

Changed live on 3 Dec 2026 at about 11:36 UTC (owner): question 5 read "Name a country in Asia" with "A UN member state" only as the small hint,
and 42 players typed Taiwan (also Hong Kong, Macau, Tibet, Palestine). The prompt is now "Name a UN member state in Asia" and the hint
is gone. Nothing was re-scored: those answers were already refused with a wrong note, and only 64 of 1,652 first plays scored 0 on it.
