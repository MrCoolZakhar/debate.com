# For Christian: the money items Peter approved (23 Dec 2026)

Peter went through a whole-site list on 23 Dec 2026 and said yes to these. They touch payments, tickets, who a payment covers or your
conference screens, so his chat built none of them. Line numbers are from `feature/conferences-auth` that day. Tick them off here.

## Wrong amounts and lost choices
1. **"I pay for 3 of 10" can turn into 10.** `apply/ConferenceApplyClient.tsx:1033`: `payForCount` is not in the saved draft
   (`coverMode` is, about line 1554) nor in the signed-out draft (2055). After a reload or a Google sign-in it falls back to the full
   size and Submit buys 10 tickets. Save and restore it with `coverMode`.
2. **Changing All, Some or None on an edited application is lost.** The edit path (about 3610) saves `spots_pledged` but never calls
   `setDelegationCover`, which a first application does (3442). Save both, and say so when the second one fails.
3. **Pay button before anyone is accepted.** The resubmit link (3669) goes to `/apply/confirmation?role=..&resubmitted=1` without the
   `timing` a first application sends (3560). Pass it.
4. **Emptying a price saves it as free.** `manage/[slug]/settings/roleSetup.tsx:728`: `parseFloat(value) || 0` on blur. An empty or
   unreadable field should put the old price back; only a typed 0 is free.
5. **A payment reminder can go out twice in one day.** In `ApplicationsView.tsx`, `remindedWithinCooldown` (about 3671)
   ignores the error of both its reads, so when they fail nobody looks "reminded already" and `handleBulkRemindPay` emails everyone
   again. Check both errors, send nothing and ask to try again. The lasting
   fix is the one your comment names: a `queue_payment_reminders` function with the check in SQL.

## Import as one step
6. Today the browser writes each person one by one, so closing the tab halfway leaves half an import. `scratch-import-one-step.sql` is a
   draft of `import_people(p_conf, p_accept, p_rows)`: same writes, same order, all or nothing. It is yours because it marks people paid
   and raises paid places. Tested undone on the demo conference with **unpaid people only**: allocation, a country already taken (noted,
   the import goes on), one school typed two ways, a failure halfway (nobody added). **Not tested:** people marked paid, places, updates
   to people already there. `import/page.tsx` still needs wiring to it, with the invite emails after it returns.

## Slow reads
7. **The organiser payments list takes 3.9 seconds** (5,156 opens since 29 Nov, plus 920 of a sister read at 4.0 s). About 7% of all
   database time. The `payments` read joined to `invoices` is the one to replace. Next: the `sync_...(p_conference_id)` call, 0.64 s,
   12,028 times; `invoices` by application, 0.7 s.
8. **The Delegations tab re-reads all the money every 10 seconds** (`applications/delegations/useLiveRefresh.ts:20`). Keep allocations on
   the timer; re-read money after an action or when the person comes back to the tab.
9. **The conference page asks about ten questions one after another** for a signed-in visitor. Send them together.

## Remove
10. **The three hidden allocation screens** (chairs, delegations, independents) open only by typing `?mode=` on the Allocations page
    (`allocations/page.tsx:2325, 2394, 2398`). About 2,000 lines with money code inside. Peter said delete.

## Two screens he chose from the drawings (https://claude.ai/artifact/9cZaYADMp42yvjX2S23HXE)
11. **Purchases: option A.**
12. **The review step of the application form: option A.**

## One sentence in the Terms
13. Section 8 says credits "aren't transferable", but gifts are sold and credits can be sent. Proposed:
    > Credits are for use on the platform. They have no cash value and can't be refunded for money. You can pass them on only through
    > the gifts and transfers Gavelling offers.
