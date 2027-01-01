---
paths:
  - "src/app/conferences/*/apply/**"
  - "src/app/manage/*/{applications,team,allocations}/**"
  - "src/lib/{applicationUploads,applicationWindow,applicationsListSelect,applyDraft,applyQuestionPages,assignmentFit,customQuestions,guestApplyDraft,roleCombos,roleTimeline,conferenceDates,publicConferences}.ts"
---

# Applications and Participants

- **Applications and participants.** Several roles per person (9 Nov 2026): a person may apply to several roles at one conference; accepting one drops their other applications under review (deleted; withdrawn with a refund_due item if money is on it; withdrawn if it leads a delegation with members).
- **One writer for allocations.** `allocations/insertAllocation.ts` gives a person a place (one-place check, undo, the allocation email when the conference sends it by itself). The Allocations page and the review pop-up on Applications (`allocateHere`) both use it; never write `conference_allocations` for a new place another way.
- One accepted role per person (16 Nov 2026, owner): anyone may apply for another role while holding one; accepting a role that does not combine goes through accept_role_swap_check and accept_role_swap, which remove the old role completely (allocation, delegation, dais, team access, the old application) in one transaction; a paid old role keeps its paid ticket on the person and opens a refund_due in Things to Do; a lone delegation leader, a leader holding delegation tickets, or payments on both applications are refused with a sentence.
- Team roles still combine.
- Database: guard_application_write, triggers aa_one_role_guard and zz_one_role_drop_others, application_payment_on_hold.
- Pay when they apply (payment_timing 'with_application', 1 Dec 2026): the application is saved as payment_pending, organisers see it under Not paid, it becomes submitted in the database once paid or proof is uploaded, and the confirmation page shows only after that (apply/finish).
- Invoices are created by the database: trigger zzz_app_sync_invoices_now runs _sync_participant_invoices on insert, on status to submitted, accepted, assigned or checked-in, and on a role change (18 Nov 2026); a sync error never blocks the application.
- A role's window and its fee phases are one timeline: `enforce_role_config_timeline()` in the database, mirrored by `src/lib/roleTimeline.ts`; dated prices must be back to back and ARE the window; refusals are `arc_timeline_*` with sentences in `CONSTRAINT_MESSAGES`.
- "Open" is judged by the database clock (`src/lib/applicationWindow.ts`).
- `guard_application_write()` refuses a self-submitted insert without nationality and date of birth.
- A lost insert response must never strand an applicant: `handleSubmit` adopts an existing live application before inserting and after a network failure.
- Public prices go through `src/lib/publicFees.ts`; `conferences.fee_amount` is stale.
- `payment_available` (opt-in) is the only payment reminder; **never re-enable or re-schedule cron `payment-reminders`**.
- `conference_is_test` is the SQL twin of `isTestConference` (`src/lib/publicConferences.ts`): change both.
- A conference with a test word in its name (test..., demo, sample, dummy, fake, placeholder, lorem, asdf, qwert) can never be public: the CHECK `conferences_no_test_public` (owner, 16 Nov 2026; demo conferences and listings exempt; record `scratch-no-test-public.sql`), its sentence in `CONSTRAINT_MESSAGES`.
- `email_address_failed(email)` means the ADDRESS failed, never its batch.
- `profiles.display_name` (live) wins over every stored copy.
- A new client write to a `profiles` column needs a GRANT first.
- Redirect-only addresses live in `next.config.ts` `redirects()`, never in page files.
- `looksIndependentName` warns, never blocks.
- Dates to be decided are public (`hasNoDates` / `DATES_TO_BE_DECIDED` in `src/lib/conferenceDates.ts` are the one test and wording); spotlights stay dated only.
- The Applications page's "Export Excel" (`applications/exportWorkbook.ts`, SheetJS loaded inside the click, nothing read from the server) writes "<ACRONYM> applications.xlsx" with three sheets, rows oldest submitted first: "Overview" (Name, Email, Date of birth, Age, Nationality, Role, Status, Payment, Society, Submitted, Assigned Committee, Assigned Country) and "Full information" (the overview columns plus Experience, Head Delegate, Checked In, the aid request, the conferences listed on the application, then ONE column per question: every role's current questions in form order, then archived or removed questions anyone answered, then the financial aid form's questions; nothing is merged into an "other answers" cell, a shared question id is one column, same-label different-id questions are told apart by the role in brackets); "Allocations" (owner, 9 Dec 2026): Name, Committee, Country only, one row per allocated person, sorted by committee then country; Team Applications exports only the first two; dates of birth are real dates shown YYYY-MM-DD; `buildApplicationsSheets` is the pure builder; secretariat and staff stay out (Settings > Team).
- `conferences.external_apply_url` (set by the chat only, partners; first MUNIK, 21 Dec 2026) sends every Apply to that https site in a new tab and the apply page shows no form; the organiser imports the people.
- Several links on that site: `conferences.external_apply_links` ([{label, price, note, url}], set by the chat only, display only; read by `src/lib/externalApplyLinks.ts`). Apply As then lists the links with their prices, first MUNIK: Pakistani Delegates and International Delegates (Christian, 23 Dec 2026).
- A question with no words is saved but never shown to an applicant (Christian, 1 Jan 2027): every applicant screen reads the form through `applicantBlocks`, organiser screens through `normalizeBlocks`. `EmptyQuestionsRow` on the dashboard and the yellow line above the form builder tell the organiser.
