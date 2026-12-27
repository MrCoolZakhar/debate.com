---
paths:
  - "src/app/manage/*/financials/**"
  - "src/app/manage/*/store/**"
  - "src/app/manage/*/import/**"
  - "src/app/conferences/*/pay/**"
  - "src/app/store/**"
  - "src/app/account/manage/**"
  - "src/components/{money,gifts}/**"
  - "src/lib/{aidPool,applicationMoney,conferenceMoney,creditDiscount,creditPricing,creditSponsored,currencies,emailAllowance,feeToken,finance,freeRegistration,fxRates,giftVouchers,gifts,invoices,lifetimeOffer,marketing,marketingOrder,moneyDate,moneyItemOrder,mySubscription,paidAnnouncements,paymentWayKind,payments,pledgedSpots,publicFees,purchaseActivation,purchaseCheckout,purchasePopup,specialFeeReason,spotlight,storeSale,subscriptionManage,unlimitedStatus}.ts"
---

# Money

- **Hard rules.** Organisers are never charged.
- There is NO platform fee: card payments are direct charges on the organiser's Stripe Connect account (or the platform account for `platform_collects`) with no `application_fee_amount` except the 1 USD Gavelling Credit line a Pay when they apply checkout adds when the applicant has no credit (named Gavelling Credit, never a fee); `PLATFORM_FEE_RATE` / `PROCESSING_RATE` in `src/lib/finance.ts` are legacy, never wire them back in.
- Manual payment is a first-class path.
- Points are retired: `points_ledger` and `profiles.points_balance` are history only, never write or build on them; `award_points_for()` does not exist.
- `profiles.unlimited_status` is dead; never read it.

- **Credits.** 1 credit = 1 application (delegate, head-delegate, faculty-advisor, observer; chairs exempt), refunded on rejection.
- Prices come from the database and nowhere else: `credit_price_tiers()` (`max_qty` 500) and `credit_price_cents(qty)`; the client reads the table once (`src/lib/creditPricing.ts`) with the same rounding.
- Never type a price or a percentage into the client.
- Unlimited is flat (USD 3 a month, USD 30 a year; the `create-subscription-checkout` edge function is the truth).
- Unlimited for life (gift 20, plan unlimited_lifetime, USD 30 once) is on sale only while unlimited_lifetime_offer().live, 20 Dec 2026 06:00 UTC to 1 Jan 2027 06:00 UTC; while it is, no screen sells the yearly plan (src/lib/lifetimeOffer.ts).
- Its Job Board perks are live (20 Oct 2026; the board itself is free for everyone): members' applications appear first among the undecided in organizers' lists (decided rows sort newest first like everyone's; owner, 31 Oct 2026), silently (`conference_applicant_priority`; organizers never see who holds Unlimited: no mark, word or colour anywhere), the insights strip on every listing, job alerts and premium-only listings posted from /admin (`docs/conferences/job-board.md`).
- Chair listings are drafted automatically (unpublished) when chair applications open and for every committee created while they are open (store switch job_auto_listings); an empty board points to opening chair applications; Copy to other listings (job_listing_copy_to) copies everything except title and committee.
- Plan status is `my_unlimited_status()`, cached as ONE store (`src/lib/unlimitedStatus.ts`), re-read after every purchase, cancel or resume; never trust local state.
- Credits are always the signed-in person's own balance.
- Edge functions are called with a token read fresh at call time (`src/lib/purchaseCheckout.ts`), never one held in React state.
- Stripe's form colours come from the Stripe Dashboard.
- The Christmas discount (advent door 6, until 06:00 UTC 1 Jan 2027, Christian, 27 Dec 2026): a person's % (my_credit_discount, src/lib/creditDiscount.ts) comes off every credit purchase for themselves; the price is credit_price_cents_for(qty, pct) on the server, mirrored by discountedCents, and create-credit-checkout v7 charges it; gifts are never discounted; no odds or caps in any copy.

- **The delegation pool** (`fund_delegation_pool` 1..500): a leader moves their OWN credits in; members are covered at insert by the credit-gate trigger; the client charges nothing.
- **The Store:** spotlight prices live only in `spotlight_placements`.
- Bookings are at most 28 days, never before today or past the conference's last day, description 1..120 characters with no links or profanity; holds last 10 minutes; `store_transfer_in` 1..1000; a transfer back returns only the caller's unspent contribution.
- A short buy answers `{ok:false, need_credits}`: `useStoreBuy` opens the credits pop-up and re-calls the SAME RPC once with `p_top_up true`.
- Launch, Everything and the house booking are never cancelled.
- A spotlight is only booked for a public conference with a logo, a committee and clean wording (trigger aa_spotlight_purchase_guard, 'spotlight_not_ready'); conference names, descriptions and committee names refuse swear words ('text_not_allowed', trigger aa_block_rude_text).

- **The marketing Store** (6 Dec 2026, gift 14): the Store's first tab is Marketing and visibility.
- Every price and bundle comes from marketing_catalog (email packs 20/45/100, Instagram story 50, post 80, reel 100, social bundles, marketing bundles in marketing_bundles); bundles that include an email or Instagram pieces leave entitlements used later for free.
- Instagram orders are social_orders (order_social; the database emails info@gavelling.com; /admin Instagram Orders).
- Gift 14: 75% off one marketing purchase per conference, 14 Dec 06:00 UTC to 1 Jan 06:00 UTC (marketing_sale_live, marketing_sale_uses; store_flags.marketing_sale_preview opens it early; demo conferences always see it).
- A paid announcement repeats to a person only after 60 days.

- **Imports.** Rows need email, name and role; a blank or unknown role or payment value is an error, never defaulted; allocation problems are warnings.
- Every import is confirmed in place, never on one press (it queues invite emails).
- While paid imports are off nothing blocks and no screen says "free for now".
- Leader imports (1..200 rows, all or nothing) use ONE leader credit per delegate while charged.
- Imported applications attach by VERIFIED email only; a claim takes a credit if the claimant has one and never blocks.
- Never change claims to "always free".
- The import has no seat column and its template is an Excel file whose second sheet, Committees, lists this conference's committees and countries to copy from (owner, 3 Dec 2026); rows naming the same committee and country take its places in order.

**The email allowance.** 1,000 free BULK emails per conference (only `queueAdHocEmail` sends count); packs 100 for 1 credit, 500 for 5, unlimited for 20; `email_allowance(p_conf)` is the read, the database cap the real check.

- **Financials.** Money shown to anyone is the payments ledger, never `payment_status`: `conference_money_summary` (`src/lib/conferenceMoney.ts`) is the one definition (received = Stripe, offline = manual; the dashboard strip and the Financials header show them added as one Received figure, Christian 9 Dec 2026; outstanding = open invoices of accepted people).
- Outstanding is the open invoices of accepted people with an account; imported people who never signed up are Financials' separate unclaimed line. conference_money_summary and financials_dashboard give the same Received and Outstanding for every conference (checked on all 65 with money, Christian 9 Dec 2026); change them together.
- A two-part ticket (payment_plans, AUMUN X only) shows its booked second payment as Scheduled on /pay and as 'Charged to their saved card on {date}' in Financials; it is never To pay.
- `payment_status = 'paid'` is an access flag; never multiply it by a fee.
- Every Financials number is `financials_dashboard(p_conference_id)`, never a sum of rows.
- A price shown to a person or put in an email ({{fee}}) is read from their invoices (`money_for_applications`, `role_fee_net_minor`, `my_voucher_discount`, `my_advisor_ticket_price`, `aid_review_fees`), never rebuilt from the role settings; `activePhaseFee` is only for public prices and set-up screens.
- Manual money is recorded ONLY through `mark_invoices_paid` and taken back ONLY through `mark_invoices_unpaid` (card items must be refunded); the Applications page never changes money: no Mark paid, Mark unpaid or Remove waiver there; its payment labels, filters, tiles and export, and the Allocations Paid filter, read `money_for_conference` through `src/lib/applicationMoney.ts` (`moneyState` is the one definition).
- Payment set-up is written ONLY by `set_payment_setup`; a payment link needs the link, in-person payment its instructions, a phone number the number (manual kind `phone`, 1 Nov 2026: stored in `conferences.payment_phone`, sent in `p_url`, read by payers through `payment_phone_for`, never through `my_pay_overview`).
- Several payment methods (prompt 31, 9 Nov 2026, C.D. MUN): the set-up above is the MAIN method (named by `set_payment_method_name`); up to 4 extra MANUAL methods (never card) are written ONLY by `payment_way_save` and hidden ONLY by `payment_way_remove` (nothing deleted), listed by `payment_ways_list` (`financials/onboarding/PaymentWays.tsx`, after "Are you using multiple payment methods?" in the Payment Method pop-up); payers pick one in "Select Your Payment Method" on /pay (`pay/PaymentMethodPicker.tsx`) only when `my_pay_overview.conference.ways` is not empty, and an extra method starts through `start_manual_payment_way` (its phone through `payment_way_phone`, its link through `/pay/go?way=<id>`); one-method conferences behave exactly as before.
- The Financials welcome pop-up (`financials/onboarding/PaymentFlow.tsx`) is 1 bank country, 2 currency, 3 How Payments Work (a Stripe card only where Stripe works for that country, a proofs card always; the Payment Method pop-up skips it), 4 how people pay, 5 set-up, 6 registration fee, 7 add-ons, Done; every payer-instructions field carries the hint "No need to ask for screenshots. Payers upload their proof on Gavelling and you accept it in Financials".
- A refund moves money; Mark unpaid does not and is NEVER shown as a refund (`refunded_cents` vs `undone_cents`).
- A partial refund keeps the item paid at a lower price; a full refund closes a removable item and leaves a person's own fee owed.
- A fee waiver is removed ONLY through `remove_fee_waiver`.
- Attendance never changes payment.
- Every amount goes through `formatMoney` / `formatCents` (`financials/shared.tsx`).
- The Financials currency chip IS the conference currency and changing it changes the conference's currency (prompt 136; there is no display conversion any more).
- One currency per conference (`conferences.fee_currency`), locked once money has moved; the client never sends a currency.
- Financial aid is one pool per person spent by the database (`apply_aid_pool`, never called by the client) and never refunded.
- `advisors_pledged` counts only the advisors coming with a faculty advisor; their own ticket is their role fee.
- Stripe Connect `start` needs `can_write_financials`.
- **Money functions only Christian's chat changes** (`docs/conferences/delegations-money-answers.md`, 19 Oct 2026): `sync_participant_invoices`, `settle_invoice_effects`, `cover_pledge_spot`, `pledge_covered_application_ids`, `_apply_pledge_cover_to_app`, `apply_pledge_coverage_society` / `_all`, ticket numbering (`renumber_pledge_spot_labels`, `renumber_delegation_tickets`, trigger `zz_renumber_delegation_tickets`), `add_pledged_spots`, `add_pledged_advisor_spots`, `remove_pledged_spot_invoice`, `trim_excess_spot_invoices`, `zz_app_role_switched` / `_app_role_switched`, `invoice_price_locked`, `money_daily_check`, `my_pay_overview`, `fin_attention_due_v2`, stripe-webhook and create-checkout.
- Anything that creates or changes invoices or tickets, payment status, coverage, or moves a paid person between roles or delegations goes to Christian's chat first (a note or the SQL; they test and apply it).
- Leaders pay their own ticket and are never covered by tickets they bought.
- Tickets are never numbered (Christian, 9 Dec 2026): every screen, list, email and document shows items with the same name, price and state as one row '{name} x {N}' (displayName and groupMoneyItems in src/lib/moneyItemOrder.ts); invoices and receipts keep their document numbers; past conferences keep their stored names.
- A leader's money headline is the Paid figure /pay shows (`my_pay_overview`), counts are tickets ("12 of 15 Delegate Tickets paid"), never a second total.
- `connect-onboard`, `create-checkout`, `refund-items` and the webhooks are edge functions not in git: read them with the Supabase MCP tools.

**Stripe's own limits live only in `create-checkout`:** a metadata value is capped at 500 characters (`setIdListMetadata` spreads ids; nothing may depend on that metadata, the webhook matches by `payments.stripe_checkout_session_id`) and Checkout takes at most 20 line items (`fitLineItems` groups by kind and unit price).

- **/pay** reads everything from `my_pay_overview` (the caller's own items only).
- Proof is required to finish a manual payment unless the way is in person (image or PDF, 10 MB); started payments are held 1 hour (start_manual_payment, owner, 9 Dec 2026; an expired one says No proof sent within an hour).
- A payment-link tab is opened inside the click, before any await.
- Every pay button is LOCKED while payments are not set up (`participant/PaymentsLocked.tsx`); applications never wait for payments and nothing blocks publishing or opening a role on `conference_payments_ready()`.
- Referral codes are removed from every screen; WorldMUN counts referrals through its own application question; the database objects remain and nothing shows or accepts them.

- **Special fees (9 Nov 2026):** conference_special_fees + targets (people, delegations, an answer); live rules; role_fee_net_minor and Delegate Tickets read them; only unpaid unlocked invoices are re-priced.
- Card checkout prices role fees with role_fee_net_minor (create-checkout v24).
- The organiser's card and pop-up: `financials/SpecialFeesPopup.tsx`.
- A special fee is never hidden (owner, 12 Nov 2026): the apply Overview (special_fee_quote) and /pay (special_fee_items) show the item under the organiser's own name for the special fee with an i saying the normal fee and why (src/lib/specialFeeReason.ts; prompt 90, 10 Dec 2026: no 'Special' prefix, and a special fee's name may not repeat another fee name at the conference); the role page takes the special fee as feeToday (special_fee_reason).
- Two-part payment (conference_special_fees.instalments = 2, payment_plans, charge-plan-instalments hourly) is a hidden option the chat sets for AUMUN X only; never add a setting, toggle or copy for it in any organiser screen.

- **Gifts (2 Dec 2026, owner: Christian).** A gift is credits (1 to 500, priced by `credit_price_cents`) or Unlimited days (30 for USD 3, 365 for USD 30) sent to ONE person, a Gavelling account or an email address.
- `public.gifts` is never read directly; everything goes through RPCs (authenticated, jsonb): `gift_find_recipient`, `send_gift` (balance, card or a gift the sender already owns via `p_gift`; `{ok:false, need_credits}` when short), `cancel_unpaid_gift`, `my_received_gifts`, `my_sent_gifts`, `my_incoming_gift`, `mark_gift_seen`, `open_gift`.
- Only the person a gift is for can open it (a gift code typed into `claim_promo_code` too).
- The database sends the recipient's email itself; the client sends nothing.
- An unopened gift goes back after 60 days: credits to the sender's balance, Unlimited as a 'ready' gift they can send again.
- Card gifts pay through the edge function `create-gift-checkout` and the stripe-webhook kind 'gift' (both deployed at the test pass; until then a card call shows friendlyError's sentence).
- `src/lib/giftVouchers.ts` is the one client library (wrappers, `openGiftPopup()`, the voucher look, `inkFor` the twin of the database's `_gift_ink`); the voucher is `src/components/gifts/GiftVoucher.tsx`, the pop-ups are `GiftHost` (Send a Gift, and `?gift=sent` after a hosted payment) and `GiftArrivalGate` (You Got a Gift).
- Platform gifts (crisis_gifts) still open with `activateMyGift` (`src/lib/gifts.ts`).
- Rules: `docs/conferences/business-model.md` ("Gifts").

**Money documents.** Lines and amounts are a ledger snapshot and can never be edited; one shape (`src/components/money/moneyDocument.ts`) is drawn on screen and as the PDF (`@react-pdf/renderer`, loaded only on Download); amounts are the currency code and two decimals. A receipt lists only what was paid; a refund gets its own document.
