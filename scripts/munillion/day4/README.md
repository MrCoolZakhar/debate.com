# MUNillion game 4 (30 Nov 2026)

Seeded unpublished on 29 Nov 2026 with execute_sql, one DO block per question:
- Questions 1 to 4 from the JSON files here (`1-un-agency.json`, `2-star-flag.json`, `3-preambulatory.json`, `4-no-a.json`).
- 5 and 7 as `applied-5.sql` and `applied-7.sql`, built from `5-currency.json` and `7-female-leader.json`.
- 6 as `applied-6-capital-conference.sql`: the answers come from the conferences table by slug and tier, chosen by `build_q6.py`. Then `q6-notes.sql` adds one "X is in City. Country's capital is Y" note for each public conference outside a capital.

The lists were checked by web fact-check agents: star flags, the 2025 and 2026 female leaders, and currencies against ISO 4217.

Publish with: `select munillion_admin_publish(4, true);`
