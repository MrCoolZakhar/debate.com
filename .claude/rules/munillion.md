---
paths:
  - "src/app/munillion/**"
  - "src/lib/munillion*"
  - "src/components/**/Munillion*"
---

# MUNillion

Read `docs/munillion.md` ("Building a Game" and "Standing Rules") before building or changing a game: most of the work is in the database, where this rule does not load by itself.

- Games are permanent and will be replayable, so answers must stay right for good. A question whose answer changes over time says "as of <date>".
- A correct answer that gets refused is a bug: closed lists are complete, and other spellings and languages are aliases. A different thing is never an alias.
- Competitive games are locked once awarded. No past play is rescored without Peter's yes.
- **"Name a word" means one word** (Christian, 23 Dec 2026): a question that says "a word" (rhymes, letters, spelling) never accepts an answer of two or more words. "Apple slices" does not rhyme with "crisis"; "slices" does.
