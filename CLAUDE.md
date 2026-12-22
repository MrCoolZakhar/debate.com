# Gavelling

This file is the core that is always loaded. Rules for one area live in `.claude/rules/` and load by themselves when you open that area's files. Keep this file under 150 lines: a new rule goes in the area file unless every session needs it.

## What Gavelling is
Model UN software at gavelling.com. One Next.js 15 / TypeScript / Tailwind 4 codebase, one Supabase project (`luruhkwrgisytejswlas`), hosted on Vercel.

- **Sessions**: chairs run a live committee. No account, a 6-character code plus a 4-digit chair password, free forever. It is the top of the funnel.
- **Conferences**: organisers run a whole conference (applications, seats, payments, emails, documents, awards) and never pay. Participants pay with credits: 1 credit = 1 application.
- **Gavelling Crisis** (`/crisis`), **MUNillion** (`/munillion`, the daily game), the job board, guides and blog.

Who uses it: chairs on one laptop in front of a room, often on bad Wi-Fi; delegates, usually teenagers, on phones; organisers who set up once, under pressure, and leave when a page asks too much; faculty advisors following their students. The main competitor is MyMUN.

## Who decides
- Peter and Christian are both owners; a decision by either stands. Settled product decisions are in `docs/owner-decisions.md`. Read it before changing, merging or removing an existing screen or flow. If a request goes against one, say so and get a yes.
- Peter's side: sessions, crisis, design, growth, emails, MUNillion. Christian owns money and most of the conferences layer, and pushes to the same branch: check `git log --author=Christian -- <file>` before editing a shared file, and never restructure his code in passing.

## Lines never to cross
1. **Production.** gavelling.com deploys from `claude/muncommand-recreation-9yjin`. Touch it only when Peter says "push to production", and not while conferences are live: a deploy rebuilds every public conference page and has taken the database down. Before a push, check every new or redesigned public page has its own share picture (`.claude/rules/growth-seo.md`).
2. **Email.** Never call a function that can send email to test it, whatever its arguments are called: one "dry run" sent 440 emails. Test in a rolled-back transaction, or send to info@gavelling.com. Cron `payment-reminders` stays off. To stop everything: `select public.email_pause('reason');`
3. **Money.** Christian's chat makes every change to invoices, tickets, payment status, coverage, refunds, Stripe, or moving someone who has paid. Hand over a note or the SQL. Never write `payment_status` or an invoice status directly, even in test data.
4. **Database.** For any change, tell Peter in plain words what it does and get his yes. His request counts as the yes when it plainly asks for that change. Look at the live schema first, test in a rolled-back transaction, then `apply_migration`.
5. **Live rooms.** During a conference, ship nothing risky switched on. A bad trigger once stopped a live crisis for 12 minutes.
6. **Privacy.** Row-level security is the real protection; hidden buttons are not. Delegates never see chair notes, ratings or unpublished awards. No third-party analytics or tracking. Never bypass a private CV.
7. **Competitive MUNillion games** are never changed or rescored after the prizes, and no past play is rescored without Peter's yes.

## How to work here
- Branch: `feature/conferences-auth`. Pull before you start. When a piece is finished, build, commit and push without being asked.
- Stage only your own files, by path: other sessions leave work in this folder. Include new files your code imports. If you are behind, use `git pull --rebase --autostash`. Never run a bare `git stash` or `stash pop`: it has mangled the tree three times.
- Check your work: `npm run build` once, `npx eslint` on the files you touched, and read your diff. If the change shows on screen, look at it at desktop and phone size, fix what is wrong, then stop the server.
- Delete a block of code by exact lines, never with a multi-line regex.
- When code makes a doc or rule wrong, fix it in the same commit. Put the rule in the rule file and the story in the commit message, not here.
- Cost is a standing check (Christian, 21 Dec 2026): every change says whether it raises or lowers what we pay Supabase, Vercel or Resend, and flags cheaper ways that keep performance.

## Traps in this codebase
- **Silent failures.** supabase-js does not throw. A write that matches no rows returns no error, so every write that matters uses `.select('id')` and counts rows. A failed read looks like an empty answer, so check `error` before treating null as "nothing there".
- Session tables accept writes only through `sessionClient(code, suffix)`. A signed-in organiser's token does nothing there.
- Signed-in reads and writes use `getAuthedClient` (or `getFreshAuthedClient()` in pollers). Key effects on the user id, never on the token or session object.
- People never see a raw error. Use `friendlyError(error, fallback)`, and add a sentence to `CONSTRAINT_MESSAGES` for any new database check they can hit.
- The schema and edge functions are not in git. `scratch-*.sql` files are records or drafts, not the truth.
- Public conference pages are cached for a day and rebuilt when the conference changes. Never shorten that to make an edit show.
- Prices come from the database, never typed into the client.
- **One read never returns more than 1,000 rows, and nothing says so.** Lists of all conferences use `readAllRows` (`src/lib/publicConferences.ts`).
- No page may re-read whole lists on a timer or for every person: the database is small and conference days are heavy.
- Some rules live twice, in code and in the database (names, slugs, test conferences, fee timelines). Change both.

## Design
Peter chose a **fresh visual direction** on 22 Dec 2026. Until he votes on a proposal, live pages keep their look and new screens match the pages around them. `.claude/rules/ui.md` has what stays, what he hates and the components to use.

The test for every screen: could a 12-year-old set this up? One obvious next step, plain words, good defaults. Simple means fewer words, never bland.

## Where to look
Read the file before working in its area, above all when working only in the database, where nothing loads by itself.

| Area | Read |
|---|---|
| Live rooms: chair, delegate, advisor, voting, join, create | `.claude/rules/live-sessions.md`, then `docs/sessions/<area>.md` |
| Money, credits, the Store, gifts, imports, /pay | `.claude/rules/money.md` |
| Applications, roles, participants, export | `.claude/rules/applications.md` |
| Email, campaigns, founder reports | `.claude/rules/email.md` |
| Sign-up, names, conference picks | `.claude/rules/identity-and-sign-up.md` |
| Creation wizard, publishing | `.claude/rules/wizard-and-intent.md` |
| Checkmark, organiser dashboard | `.claude/rules/checkmark-and-launch-track.md` |
| Committee rooms, live-room prompts, allocation reveal | `.claude/rules/live-rooms.md` |
| Custom and press committees, Documents page | `.claude/rules/committees-press-documents.md` |
| Listings, claims, country hubs | `.claude/rules/listings.md`; the daily job: `docs/conferences/listings-job.md` |
| Delegations | `docs/conferences/delegations.md` |
| Job board / awards | `docs/conferences/job-board.md` / `.claude/rules/awards.md` |
| Google, share pictures, slugs, spotlights, traffic | `.claude/rules/growth-seo.md` |
| MUNillion | `docs/munillion.md` |
| Crisis | `docs/crisis/README.md`, `docs/crisis/decisions.md` |
| Advent calendar (until 25 Dec 2026) | `docs/conferences/advent-calendar.md` |
| Languages | `.claude/TRANSLATIONS.md` |
| Folder map, sign-in clients, allocations | `docs/where-things-live.md` |
| Switches and unfinished work | `docs/switches-and-pending.md` |

`docs/conferences/` and `docs/history/` hold older background; where they disagree with a rule file, the rule file wins. Old code comments cite the previous layout: "CLAUDE.md §2" is now money, §3 growth, §4 and §5 the conference areas above, §6 email, §8 `ui.md`; "AGENTS.md rule N" is `live-sessions.md`, same numbers.

## Commands
```bash
npm run build                # type-checks too; waits its turn if another build is running
npx eslint <files>
npm run check:indexability   # after a routing or SEO change
npm run check:og             # after changing metadata or share cards
node scripts/i18n/check-locales.mjs
```
