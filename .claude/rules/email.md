---
paths:
  - "scripts/newsletter/**"
  - "src/app/manage/*/communications/**"
  - "src/app/unsubscribe/**"
  - "src/app/r/**"
  - "src/lib/{adHocEmail,defaultEmails,emailAllowance,emailAscii,emailAttachments,emailBlocks,emailCampaigns,emailCard,emailDelivery,emailEvents,emailHtml,emailTokens,emailUnresolved,eventEmailPreview,allocationEmail}.ts"
  - "supabase-functions/**"
---

# Email

## What every email must do (Peter, 28 Dec 2026)

- **On brand, simple, high level, and it converts.** One email, one job, one main action. If it has no job for the person reading, it is not sent.
- **Written for the person who gets it**: delegate, organiser or chair. The exception is the welcome: ONE version for everybody, never a separate one for MUNillion players, because the aim is to turn players into users.
- **Show how Gavelling works.** Most chairs and organisers reading have never used it.
- **The reference is MyMUN's "Conferences we picked for you this month"**: one block repeated (a conference, a picture, five facts, one button), about the reader and not about us. Take the principle, never copy the look.
- **It must reach the inbox**: confirmed addresses only, daytime where the person is (`conference_timezone(country, timezone)` gives it for a conference), no sudden jumps in volume.
- **Before adding an email, look for one to join or remove.** Check what else the same person gets that week.
- The monthly newsletter stays and goes to everyone with a confirmed address who has not said no, from the day they join. Sign-up (`TermsLine`, `authModalKit.tsx`) and section 12 of `/privacy` say so in the same words: "Your account includes our newsletter. You can stop it any time." (Peter, 28 Dec 2026). Change them together.
- **People who never confirmed their address** get one email only, the welcome that asks them to finish signing up. No newsletter, nothing else.
- **Unsubscribing is two separate lists**: Gavelling news (`profiles.notify_email_marketing`) and conference announcements (`profiles.notify_email_conferences`). Stopping one never stops the other. `email_optouts.scope`: `news`, `conferences`, `marketing` (both), `all`. That table has a row for every address ever written to: only rows with `opted` = true have unsubscribed.
- **Never say how many minutes the checkmark or set-up takes.** Naming the checkmark is good.
- **Organisers get**: the first application, the first payment, one Monday email in weeks with news, and one catch-up a month if they went quiet. No other series.
- **Every review starts by counting again, today**, even if a number is a day old.
- Judge an email by what people did next, never by raw clicks: school mail scanners open every link within a minute. Leave out clicks under 60 seconds or on two links within 10 seconds (`_email_human_clicks(campaign_id)`; `admin_email_campaign_report` already does). Opens are not tracked, by policy.
- `email_pause()` does **not** stop the organiser set-up series: `send-setup-nudges` posts straight to Resend. To stop everything, also switch off cron `organiser-setup-nudges`.

## How our emails look

- Every email has a picture: the real product redrawn with made-up data, or a conference's share card. Never an invented interface.
- **One layout for every email, `gv_mail_card(jsonb)`** (record: `scratch-email-card.sql`), but each email opens with a different centrepiece (`art`: number, flag, face, ticket, receipt, code, codes, team, chair, leaf, card, search, picture). Peter, 28 Dec 2026: they must not all look alike.
- **Never an icon in a circle or tile** (Peter, 28 Dec 2026: ugly, "does look very AI generated"). In its place: a real picture, a flag, a logo, a face, a big numeral, or only words. `public/email/icons` stays for the founder reports and for emails already sent.
- Say only what helps the next tap. The first-application email has no list of details: they are in the application.
- Chairs do not always go free: read the fee before writing "None".
- Pictures come from gavelling.com, never from the storage address (filters trust it less). `gv_mail_card` and its samples use `public/email/brand`; those files are live only after a production push, so no email that uses them is switched on before it.
- **One button**: the one main action, or one per conference in a list of conferences. Everything else is a bold underlined link. Conference names link to their pages.
- A country or an allocation is shown with its flag.
- A short preheader followed by invisible filler, so the inbox preview shows only that line (built into `scripts/newsletter/`).
- Team emails go through `email_outbox` from Gavelling's own address, never Peter's personal Gmail.
- Tests go to info@gavelling.com.
- **Numbers of conferences and countries come from `src/lib/siteCounts.ts`**, the same ones the homepage shows, always the highest true figure (Peter, 28 Dec 2026).
- **"Where next" lists three conferences**: WorldMUN until it is over, then ones in the person's own country, then the nearest. Only conferences taking applications on Gavelling, never a listing. Use `email_next_conferences(user, countries, exclude, n)` (record: `scratch-email-next-conferences.sql`); its table `country_nearness` and `src/lib/nearbyConferences.ts` change together.
- **The email for people who never confirmed holds only the code**: a title, one sentence, one button (Peter, 28 Dec 2026).
- **No see-through WebP picture in an email**: Gmail puts a black box behind it (seen 28 Dec 2026 on the founders' photo). Use a see-through PNG with a thin white edge, which is clean in light and dark mode (a JPG on white becomes a white box in dark mode). Conference logos are often see-through WebP, so any email that shows them needs a flattened copy first. A local drawing never shows this: look at a test in Gmail.
- **Screens in emails are the newest ones.** When the chair, delegate or organiser screen changes, replace the files in `public/email/shots`, `snapshots` and `brand` under the same names.
- **The 28 Dec 2026 designs send through `_mail_put` and one switch each** (`email_design_switches`; record: `scratch-email-new-senders.sql` and `-2.sql`). Senders: `queue_code_reminders`, `queue_organiser_firsts`, `queue_organiser_monday`, `queue_organiser_catchup`, `queue_invite_nudges`, `queue_delegate_moments` (first argument `p_preview`, default true, writes nothing), plus the welcome and chair reminders inside their old functions. `email_once` stops anybody getting the same one twice. `site_pictures` goes on only when `public/email/brand` answers 200 on gavelling.com.
- **Conference logos in emails go through `email_logo(conference, logo_url)`**: it returns a white-backed copy or nothing, never a WebP. New logos get their copy from `node scripts/email-logos.cjs`.
- Say only what we know: no name made out of an address, "bank transfer" only with an uploaded proof, "bring your phone" only when the committee has a room, "Your fee: None" only when the chair fee is really 0.
- **The welcome goes only to confirmed addresses**, five minutes after they confirm.
- An offer in an email is checked against the code that gives it, on the day it is sent. The 2-credit offer for pre-registered people ended on 30 November 2026: they now get what every new account gets.

Nothing sends inline. Every email is an `email_outbox` row, rendered by a trigger, delivered by the `send-emails` edge function via Resend. Add an event to `EVENT_REGISTRY` in `emailEvents.ts`. Test emails go to **info@gavelling.com**, exempt from the hourly cap; every email carries an image.

- **Senders and switches.** `ESSENTIAL_DEFAULT_ON_EVENTS` are on when no `email_templates` row exists; an explicit OFF row is honoured.
- Payment received and the document emails are sent ONLY by the server.
- Three fixed server emails always send (receipt, refund confirmation, proof not accepted).
- Payments Fully Received (event key payment_received) goes out once per application, when its own fee is paid and nothing on it is owed (fully_paid_notified_at); receipts go out with every payment.
- One action, emails in order: a second email from the same action waits a day and is dropped if no longer true (database: email_followups, release_email_followups every 5 minutes, queue_email_later for the page).
- A pledge sends nothing; Fee Covered (spot_received) goes when the delegation pays.
- Copy with a field the person does not have yet goes out as our default copy, flagged to the organiser (email_outbox.fallback_fields).
- Allocation emails have two switches; the template's OFF stops only the email: Send and Automatic still show the seat on Gavelling without one (prompt 121, GMC 4.0, 20 Dec 2026). Switching to Automatic never turns that email back on (Peter, 22 Dec 2026).
- A delegate who turned off application emails on their profile still has their allocation shown (allocation_sent) when the organiser sends; only the email is skipped (prompt 122).
- Emailing "everyone" reaches imported people who never registered; the unsubscribe link must never be removed from a broadcast.
- Cron-only edge functions verify the DB-held `x-cron-secret`, failing closed; `send-emails` is deliberately not gated.
- Every address-level error text starts with "Invalid recipient address"; `outbox_error_is_address_level()` keys on it.
- Campaigns: `email_campaigns` + `queue_email_campaigns_tick()`; cron `email-campaigns` (every 10 minutes) IS scheduled and active; campaign v2-05 ran to about 4,900 recipients and finished.
- Run one: paste `scripts/newsletter/publish.mjs`'s output, preview with `select queue_email_campaign('<slug>')` (inserts nothing), test with `queue_email_campaign_test`, start with `update email_campaigns set started_at = now()`, pause with `paused_at = now()`, stop with `email_pause()` or `cron.unschedule('email-campaigns')`.
- `/r/[token]/[key]` stores nothing but the click.
- **Founder reports** (owner, 16 Nov 2026, record `scratch-founder-reports.sql`): the daily numbers email (`compose_daily_platform_report`, cron `daily-platform-report` 13:00 UTC) leads with critical problems (email paused or failing, stuck outbox, a money check email, burst alarms, failing cron jobs, blocking errors, sign-in dead ends), then the day, conferences added with flags, imported delegates not yet registered, money in and a short watch list; `compose_monthly_platform_report` (cron `monthly-platform-report`, 08:00 UTC on the 1st) reports the month before against the one before it with a rule-based analysis.
- Both go to the team inbox only; `p_test_to` sends one `[Test]` copy and skips the once-a-day / once-a-month guard; the content functions `daily_platform_report_content()` / `monthly_platform_report_content(date)` write nothing.
- Pacing everywhere: at most `120 - rows created in the last 10 minutes` per run.
- **Team-inbox noise** (owner, 17 Dec 2026): every MUNillion email to info@gavelling.com (subject starting "MUNillion", no conference) is held by the BEFORE INSERT trigger `email_outbox_0_munillion_digest_t` in `munillion_digest_items` and sent once a day as "Daily MUNillion digest" (`send_munillion_digest()`, cron `munillion-digest` 07:30 UTC); the jobs themselves run unchanged.
- The "Gavelling is freezing" alert (`report_slow_request`) fires only when more than 30 people waited over 8 s in 10 minutes.

### STOP ALL EMAIL

```sql
select public.email_pause('why you stopped it');   -- nothing leaves, no deploy needed
select public.email_resume();                      -- everything held goes back to pending
select * from public.email_sending_paused;         -- is it paused, who paused it, why
select status, count(*) from email_outbox group by 1;
```

Paused parks every new and waiting row as `held`, keeping `send_after`; resume puts them back; suppressed rows are never released; only the burst alarm's own email is exempt. `email_burst_check()` runs every 5 minutes: over 150 rows due in 10 minutes it alerts; over 600 it pauses everything.

### Never more than TWO emails to one address in any rolling hour

Enforced in the database by the BEFORE INSERT trigger `email_outbox_rate_cap()`, so every sender obeys it. A third row inside an hour has its `send_after` DEFERRED (61 minutes after the earlier of the pair), never dropped; after 500 attempts it is `held`. Exempt: the owner's alarm, the team inbox info@gavelling.com, suppressed rows. The cap fails OPEN, so a bug in it can never stop email. A broadcast to an address that already got two lands later, not never.

### AGENTS NEVER CALL A LIVE SENDING FUNCTION TO TEST ANYTHING

- Whatever the argument is called.
- Testing is a rolled-back transaction (`begin; select ...; rollback;`) or a send to the owner's own address, nothing else.
- Before calling anything that can write `email_outbox`, read its body and find the line that skips the insert; if you cannot point at it, you are about to send.
- This rule exists because an agent once called `queue_checkmark_emails(null, true)` believing the flag meant dry run, and 440 emails reached 424 organisers.
- Senders with NO preview flag, which always send to real people at once: `queue_organizer_reminder_emails`, `queue_request_digest_emails`, `queue_study_guide_release_emails`, `queue_chair_session_reminders`, `compose_daily_platform_report`, `admin_email_conference_organisers`, `mark_invoice_paid`, `settle_invoice_effects`, `review_payment_batch`, `queue_prereg_credit_campaign`, `queue_email_campaigns_tick`, `queue_email_campaign_test`, and others.
- Never re-enable cron `payment-reminders`.

## Chairs, and mail that never arrives (Peter, 23 Dec 2026)
- **A chair is told they are chairing, never about an "allocation".** Either "this is your committee" or "you haven't been assigned a committee yet". Our copy has versions per reader (`emailAudience` and `AUDIENCE_EVENT_EMAILS` in `defaultEmails.ts`); an organiser's own words still go to everyone, except that `chair_accepted` is a separate email they can write for chairs.
- **A chair's committee is the dais** (`conference_committees.chair_user_ids`, `loadChairDaises`), not their application, which is empty for most. A failed read stops the email: never "no committee yet" because we could not look.
- `supabase-functions/event-emails` holds the same wording for acceptances released by the database. v5 is written and **not deployed**; deploy it only after the site carries `public/email/snapshots` and `tile-gavelling.png`.
- **Email pictures come from gavelling.com**, never from `supabase.co`: the domain should match the sender.
- **The inbox line never starts with "Hi Name,"** (`buildPreheader`).
- **Unsubscribe** (`scratch-email-reach.sql`, applied 23 Dec 2026): the mail app's own button after one of Gavelling's newsletters stops newsletters only; after a conference's email, or with no account, it stops everything. `EmailReachNote` tells somebody whose emails are off, on their own page.
- **Bounces and spam reports**: `/api/emails/resend-webhook`, off until `RESEND_WEBHOOK_SECRET` is set. Only bounced, complained and suppressed; never delivered, opened or clicked.
- The builder shows the line in the inbox and warns about what spam filters mark down (`looksLikeSpam`); it never blocks a send.

## Added 23 Dec 2026 (Peter's answers to the site audit)
- **The same email is never queued twice**: a BEFORE INSERT guard (`scratch-email-repeat-guard.sql`); an application receipt not twice in 14 days. An organiser sending the same message to some of the same people within 30 days is warned first and may send it again (`findSameSend` in `adHocEmail.ts`, used by Communications and the Applications window). Nothing automatic repeats itself word for word: a second reminder gets its own wording (Peter, 28 Dec 2026).
- **Questions** (Peter, 28 Dec 2026): the first question at a conference goes to the whole team, after that to whoever has ever answered one, and until somebody has, to the main organiser. The database decides (`question_email_people`, trigger `email_outbox_a2_question_people_t`), so the site may keep writing to everybody.
- **Unfinished applications** (Peter, 28 Dec 2026): two reminders at most, then one last email 3 days before applications close (`queue_draft_reminder_emails`, `render_draft_reminder_kind`, column `closing_reminder_at`). A conference that chose one reminder gets one and no last email. At most 400 a day.
- **Gift emails** carry no name in the subject: "You got a gift on Gavelling".
- **`/api/emails/queue-participant` takes no words from the browser**: only a conference, an event and application ids. Everything the email says comes from the database.
- **Allocations that nobody sent** (`scratch-allocation-release.sql`): `queue_allocation_notices` writes to the organiser 14 days before the start about people with a country who were never told, and `release_due_allocations` sends what is left 7 days before, even on manual. Both functions default to a preview. **Their two cron jobs do not exist yet**: Peter reads the wording first. The schedule lines are in the SQL file.
- **Emails say allocation or place, never seat** (migration `emails_say_allocation_not_seat`, and `defaultEmails.ts`, `emailEvents.ts`). An organiser's own saved copy is never rewritten.
- **The Messages page counts through `sent_email_summary(p_conf)`**, never by reading `email_outbox` rows: that stopped at 1,000. The people of one email are read when it is opened.
- **Emails to many people go in parts** (`src/lib/outboxBatches.ts`, 23 Dec 2026): ids are read 100 at a time and each 100 emails leave 10 minutes after the 100 before, because over 600 due within 10 minutes pauses ALL of Gavelling's email. Every new sender that can reach a whole conference uses `readInParts` and `insertOutboxInParts`.

- **Automatic and Manual allocations** (Christian, 23 Dec 2026). Automatic is the standard for every new conference. On Automatic a delegate sees their allocation the moment they are placed, by an organiser or by their delegation leader (`delegation_place_member` and `delegation_assign_seat` mark it sent and queue the allocation email through `_allocation_email_queue`: only when it is on in Communications, 10 minutes later, and a move or an unplace before then voids it). On Manual nobody sees it, on Gavelling or by email, until Send, and every screen must say so: the confirm before switching to Manual, the strip on Allocations and `UntoldSeatsRow` at the top of the dashboard. Never hide or remove those.
