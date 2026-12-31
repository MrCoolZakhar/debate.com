---
paths:
  - "src/app/conferences/in/**"
  - "src/lib/{listings,listedConferences,listingImage,listingImageFetch,listingImageServe,nextEdition,remindMe}.ts"
  - "src/app/api/listing-image/**"
  - "docs/conferences/listings-*.md"
---

# Listings, Finished Editions and Country Hubs

- **Listings** (`docs/conferences/claimable-listings.md`, `docs/conferences/listings-job.md`, `src/lib/listings.ts`).
- Events that are not Model UN may be listed or created too (Peter, 28 Dec 2026: the engineering summit `c2gscesisccr2027` stays public). Never hide one for that reason.
- A listing is an ordinary `conferences` row with `listed_by = 'gavelling'`, owned by the Gavelling staff account, written ONLY by `upsert_gavelling_listing` (the daily job); `listing_meta` holds the sources, the checked date and the banner credit.
- It goes public only when `gavelling_listing_meets_bar()` holds AND the `listings_live()` switch is on (database).
- On every surface a listing carries "Added by Gavelling" with the gavel mark (`NotOnGavellingMark`; owner, 21 Oct 2026, replacing "Not on Gavelling yet"), shows no Apply, price, window, organiser email (`contact_email` is the conference's own general address when the daily job found one, else our inbox; never shown), secretariat or reviews, and the Delegates count only when `listing_meta.delegates_known`; it is never a spotlight, never on the homepage rail, never counted as taking applications.
- Its logo and banner are either our own public bucket `listing-images` (`<slug>/<kind>-<hash>.webp`, used as is) or third-party https URLs (never SVG, under 5 MB, a Wikimedia banner as its `/thumb/.../1920px-` URL) drawn ONLY through `conferenceImageSrc` (`src/lib/listingImage.ts`, served by `/api/listing-image`, which takes a slug, never a URL) and fetched server-side ONLY through `fetchListingImage`.
- A release empties our picture cache, and Wikimedia then turns away part of the burst (31 Dec 2026: about 160 cards lost their photo). `fetchListingImagePatiently` retries, and a refusal is remembered for a minute, never a day; only a picture that is really gone is kept as missing for a day. After a release, scroll `/explore/conferences` once and check the photos.
- Claims are manual and for the organising team only (Peter, 28 Dec 2026: wrong claims are mostly people misunderstanding). The large button reads "Are you the organiser?" (`ClaimListingButton.tsx`). First, before any sign-in, "Do You Organise X?": "I want to take part" points to the conference's own website and sends nothing; "I organise it" needs a signed-in account and opens a form with a required role, a required proof and a required tick "I am on the team that organises X. I am not applying to it", sent through `/api/contact` to the team inbox; Peter asks Claude to run `transfer_listing_to_organiser(conference, user)`, which sends one email; there is no admin tab (owner, 19 Oct 2026); removal is `set_gavelling_listing_hidden` (archived, never re-published by the job); a listing deleted outright goes on `gavelling_listing_blocklist` first (its key without the year, so no edition is ever added again; `upsert_gavelling_listing` answers `reason: 'blocked'`).
- Blocked since 29 Oct 2026 (owner): CWMUN Paris, CWMUN Rome, IEUMUN.
- Outreach (owner, 22 Oct 2026): one email per listing with a found address, as a Gmail draft in Peter's connected Gmail (petizakhar@gmail.com) that he sends himself, NEVER through Resend or `email_outbox` (Resend forbids cold email); `listing_meta.outreach.drafted_at` marks it.

**Finished editions, the bell, country hubs** (owner, 22 Dec 2026). A finished conference's page says "This Edition Has Ended" with one button to the next edition when there is one (`src/lib/nextEdition.ts`: same acronym, country, full name, and city when both have one). "Remind me" (`src/lib/remindMe.ts`) is a 'want' conference pick; the save replaces the person's whole set and leaves out wants for conferences that are over (the database would save them as 'attended'). A country hub draws `conferences/in/CountryBoard.tsx` (round flag, logo orbits, city chips, cards by month). Harvard World MUN regional editions sold by Learn with Leaders are not listed (owner: not legitimate; seven hidden).
