# MUNillion game 4 (date 2026-11-30): how to write a question file

MUNillion is Gavelling's daily MUN trivia game (players 12 to 25, Model UN community). Players type ONE answer
per question in 30 seconds; the rarer the answer, the more points. Each question file is JSON in this folder:

{
  "prompt": "...", "hint": "short line or null", "source_note": "one plain sentence naming the official source",
  "source_url": "https://...",
  "answers": [ {"answer": "Canonical name", "tier": 85, "aliases": ["other spellings people type"],
                "country": "Country name or null", "note": "short fact, under 60 characters, or null"} ],
  "wrong": [ {"typed": ["what people wrongly type", "variants"], "message": "X is a Y, not a Z"} ]
}

Rules:
- Tiers: 10, 30, 60, 85, 100. About 3 answers at 10 (the most-typed ones), about 5 at 30 (very common), the
  famous "clever" picks people type to look smart at 60 (roughly 15 to 25% of the list), everything else at 85,
  and EXACTLY ONE at 100 (The Gavel; the brief names it). Rare answers are never at 10 or 30.
- Aliases: every spelling a player might type (short forms, surnames alone when unambiguous, US and UK
  spellings, accents dropped, common misspellings are handled by the game's typo matcher so skip those).
  An alias must never also be another answer or another answer's alias.
- "country": the country it belongs to, spelled EXACTLY as a `name:` in /Users/peterzakhar/debate.com/src/lib/countries.ts
  (check that file), or null. The game shows its flag.
- "wrong": the traps people will type, each with a short, friendly, accurate message in the style
  "Bitcoin is a cryptocurrency, not a country's currency". Write 15 to 40 of these. Never put an accepted answer in "typed".
- No em dashes anywhere. Plain words. Facts must be correct: when unsure, check on the web; when still unsure, leave it out.
- Write valid JSON (UTF-8). Then run: python3 -c "import json;d=json.load(open('<file>'));print(len(d['answers']), sum(a['tier']==100 for a in d['answers']))"
  and make sure there is exactly one 100.
