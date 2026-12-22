<!-- Full current rules for this area (moved from AGENTS.md on 22 Dec 2026). Short version: .claude/rules/live-sessions.md. Older history: docs/history/. -->

## INFRASTRUCTURE

- **Supabase project:** `luruhkwrgisytejswlas` (us-west-2). There is no `supabase/` directory in git: inspect the live schema before assuming a column exists.
- **Repo:** `github.com/MrCoolZakhar/debate.com`
- **Branches:** all work lands on `feature/conferences-auth`. Production deploys from `claude/muncommand-recreation-9yjin` (Vercel, gavelling.com) and is touched ONLY when Peter says "push to production".
- **Stack:** Next.js 15, TypeScript, Tailwind CSS v4, Supabase.
- **Workflow:** `git pull` before starting, `npm run build` before committing, commit and push to `feature/conferences-auth`.
