---
paths:
  - "src/app/manage/*/*.tsx"
  - "src/app/manage/*/_launch/**"
  - "src/lib/{organiserVisits,previewFrame,usePreviewFrame,conferenceIntent}.ts"
---

# The Checkmark and the Launch Track

- **The checkmark.** The organiser checklist is exactly 7 steps with stable keys, in this order (21 Oct 2026, Financial information before Applications): `page`, `committees`, `financials`, `applications`, `communications`, `chairs` (titled "List Chair, Secretariat or Staff Positions", it opens the Job Board and is done by a chair invited or assigned, a published job listing, or "Do it Later", `conferences.jobs_later_at`), `store`; the blue checkmark is all seven since 20 Oct 2026 (owner); the 22 conferences verified that day keep theirs without a Store visit (`checkmark_store_exempt`, record `scratch-checkmark-store-and-email-copy.sql`).
- `conference_setup_status()` is the truth; `refresh_conference_verification()` stores the mark; a guard trigger rejects any direct write to `conferences.is_verified`.
- Visit stamps are written ONLY by `mark_organiser_visit`.
- A verified (or store-exempt) conference counts the Store step as done (`conference_setup_status`, and every verified one was stamped `store_visited_at` on 1 Nov 2026).
- The dashboard's "step done" cards (`SetupCompletionNotices`) take their baseline only once the checklist data has loaded and show once per browser (`gv-setup-notices-shown`).
- `intentRank` reorders pending rows and never removes one.

- **The launch track** (Peter, 4 Dec 2026, Option C of https://claude.ai/artifact/1NTkEmaKBvtqq6tDq5qVrM): the organiser dashboard is `src/app/manage/[slug]/_launch/LaunchDashboard.tsx`, mounted by `manage/[slug]/page.tsx`. The old checklist grid is gone (22 Dec 2026).
- Six steps walked in order (Peter, 17-18 Dec 2026): page, committees, applications, payments, share, chairs.
- A new conference always opens at step 1, the big button is "Next step", every step saves as you go and nothing in a step leaves the dashboard.
- On a phone the step bar shows all seven circles and only the current step keeps its word. Every grid there is `minmax(0,1fr)`: a plain `1fr` pushed three steps off the right edge.
- Page: logo (Settings' upload helpers), banner, colours and the description in a large white bubble.
- Committees: circles (emblem and short name) opening the real `CommitteeEditorModal`; "Make your own" opens it empty, a press on one of the "Popular Ones" opens it filled in (its `start` prop). Never a launch-only committee pop-up.
- **Look of the steps** (Peter, 29 Dec 2026: "still have the white background on there but make the different sections pop more"): the step stands on white and every section on it has a colour of its own (`.lt-box data-tone="gold|sage|sky|clay|plum"`), its own Gavelling icon beside the title (`SectionTitle`), and white fields inside. Never beige, and never two neighbours in one colour. It uses its width in two columns. Applications lists its parts at the left and opens one at the right in that part's colour; add a part to that list, never a longer page.
- Applications: Settings' role sheet rendered inline (`settings/useRoleSetup.tsx`, `roleSetupShared.tsx`, `RoleSheet inline`), delegates open first; never a launch-only role form.
- Payments: Christian's `PaymentFlow inline` (skips the extra registration fee step inline).
- Share: refused while the page is private (Publish first). Every Share button opens `manage/[slug]/ShareModal.tsx`. The delegate badge and QR poster are drawn in `manage/[slug]/sharePictures.tsx` and offered in both the step and that pop-up, so they stay reachable after the checkmark (Peter, 27 Dec 2026, asked by GAMUN). An online conference reads Online on them, never its saved city. The pop-up also has an "Applications are open" Instagram post and story in the conference's colours (Peter, 28 Dec 2026): they read `application_role_configs`, say "Applications open 12 January" before the window, and are hidden once nothing takes applications.
- Chairs: one invite row per committee with + for more, or open chair applications. With no committees yet it offers "Add a committee".
- **The finished dashboard** (Peter, 22 Dec 2026, Round 4) is `_home/OrganiserHome.tsx`, for a verified conference and for a track whose steps are all done or moved past. One screen from 1280x800. Its main number is the delegate places PAID FOR (settled `role_fee` invoices of live delegates, "covered by" lines left out, plus settled pledged places; never `payment_status`); a free conference counts accepted delegates. Then who still needs an allocation, not paid yet, and places free. The date strip says how much the fee moves and shows each closing date only when roles close on different days. Offers and prices come from `marketing_catalog` and `spotlight_placements`. `homeModel.ts` holds the sums, `useHomeData.ts` the reads (only while it shows, never on a timer).
- The money in the top bar shows only to owners and people with Financials access.
- The phone is the live public page in an iframe named by `src/lib/previewFrame.ts`: inside it no site pop-up, nav, footer or view counting, links do not navigate, and colours, description, banner and logo arrive live by postMessage; it reloads only after other saved changes, never while hidden.
- The tour step is gone: after the founders' welcome (main button "Book a call with us", `src/lib/contactLinks.ts`) one walkthrough lights the left menu, and "Got it" stamps `mark_organiser_visit('tour')`.
- Each step is done right in the next-move card beside a white card with the live page on a phone and "Share your page".
- Done is the checklist above; Share and the steps an organiser moved past ("Add them later") are stored in `conferences.shared_at` / `launch_skipped` through `mark_organiser_visit` (17 Dec 2026; localStorage stays as a fallback); the checklist keys switch with `store_flags.launch_track_keys` (section 10).
- Free conferences open delegate applications on Publish in the wizard, and a blank description is written from the wizard's answers, never mentioning dates, which change later (Peter, 17 Dec 2026); paid ones set their fee first.
- The public page shows "Open until <date>" on an open role with a close date (`RoleApplyCards` `closesLabel`).
