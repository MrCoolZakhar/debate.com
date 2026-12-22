<!-- Full current rules for this area (moved from CLAUDE.md on 22 Dec 2026). Older history: docs/conferences/ and docs/history/. -->

# Where Things Live

```
src/app/
  (sessions)    create, join, chair/[code], delegate/[code], advisor (the board; advisor/[code] redirects to it), voting/[code]
  (public)      /, sessions, about, contact, store, store/credits, blog/*, guides/*, [slug] (vanity), conferences/{explore,all,in,roles,new,[slug]/*}
  (participant) conferences/[slug]/{apply,pay,role/[role],papers,awards,press}, drafts/[token], invites/*, r/[token]/[key]
  (organiser)   manage/[slug]/{committees,applications,allocations,documents,communications,financials (financials/aid, /invoices, /receipts, /history),settings,store,team (Team Applications, Job Board in jobs/JobBoardPanel.tsx, Team Members),import,live,scoreboard}; /jobs redirects to team?tab=jobs
  (account)     account/{profile,cv,conferences,manage/{credits,subscription,promo}}, auth/*, cv/[id]
  redirects     /account, /account/unlimited, /account/calendar, /my-conferences, /pricing/* (to store/credits), /conferences/map, manage/[slug]/{awards,financial-aid}
  api/          ambassador, conference-view, contact, emails, geo, gifs, guides, indexnow, og, site-view
src/lib/
  sessions      types.ts, committeeService.ts (all session DB I/O + realtime), sessionSync.ts, scoring.ts, sessionScoreboard.ts, settingsStore.ts, committeeFlags.ts, docNames.ts
  conferences   conferenceAccess.ts, conferenceScoreboard.ts, awards.ts, awardsService.ts, slotGroups.ts, conferenceIntent.ts, finance.ts, payments.ts, emailEvents.ts, defaultEmails.ts, organizerPermissions.ts, publicFees.ts, seo.ts, conferenceSlug.ts, conferenceAliases.ts
  shared        translations.ts, countries.ts, supabase.ts (anon), supabase-auth.ts (getAuthedClient), sessionClient.ts (chair suffix header), friendlyError.ts, replaceUrlInPlace.ts, reportCrash.ts
src/components/ neu.tsx (tokens), DatePicker, GSelect, Portal, CircleFlag, SeatName, SiteNav, SiteFooter, GoldButton, ScoreboardTable, MotionsModal, DocumentsModal, RollCallPanel, ChatPanel, SettingsPanel, FeedbackLogPanel
```

**State.** The chair page is React state + `committeeService` + a Realtime channel through `startSessionSync` (AGENTS.md RULE 4), with `useSettingsStore` (zustand) for per-committee settings. The conferences layer uses no zustand.

**Auth clients.** Every client made by `getAuthedClient` sends the SDK's CURRENT token; a "JWT expired" answer refreshes once and retries once, silently; only a failed refresh opens the sign-in pop-up (a timed-out refresh or an offline browser opens nothing). Pollers get their client from `getFreshAuthedClient()` at call time, pause while hidden, and refresh before polling again. **Key effects and page loads on the user id, never the token or the session object.** Never put a full-screen loader on a re-read; never `location.reload()` to pick up data that can be read in place; use `replaceUrlInPlace` (`src/lib/replaceUrlInPlace.ts`) for a query-only URL change. Session pages never reset an access state to a loader from a re-check.

**Allocations.** A country seats 1, 2 or 3 delegates (`delegation_size`, triple delegations since 3 Dec 2026, migration `triple_delegations`; never more). The places of a country are equal: `conference_allocations.seat` is an internal place index, never shown or picked (owner, 3 Dec 2026); lowering the size moves people down into free places before removing anyone. `conference_allocations` is the truth for who sits where: trigger `zz_alloc_sync_application` keeps `applications.assigned_committee_id` / country and the assigned status in step on every insert, re-point and delete (15 Nov 2026).

**Database.** No `supabase/` directory and no migrations in git; the schema lives only in the remote project; `scratch-*.sql` files are drafts, not truth. Inspect with the Supabase MCP tools before assuming a column exists. RLS is the security boundary everywhere; `isViewOnly`, section permissions and hidden buttons are not. supabase-js resolves on an RLS refusal and a zero-row update returns no error: every write that matters asks for `.select('id')` and counts rows.

Deleting a conference committee removes its chat attachments through `chat_cleanup_queue`, never its submitted documents.

**Performance (31 Oct 2026).** The project was CPU-starved on Supabase Micro during live conferences; it has run on Medium since 29 Nov 2026 (120 connections, checked 22 Dec). Applied that day: lookup indexes on `conference_chair_invites` (committee / conference / invitee / lower(email)), `profiles` (email, lower(email)), `subscriptions` and `email_outbox` (due time, created_at); cron `prereg-credit-campaign` paused (finished 1 Oct); `admin_conference_overview()` reads `conference_setup_snapshot` (written by `refresh_conference_verification`, so hourly and on every refresh) instead of running `conference_setup_status()` for every conference, falling back to live only when a conference has no snapshot. Any new admin list over all conferences reads the snapshot, never the live status per row.
