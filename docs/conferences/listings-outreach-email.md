# Listings outreach email

One email per Gavelling listing that has its own `contact_email` (owner, 22 Oct 2026; rewritten 16 Dec 2026). Written as a Gmail draft in the account the Gmail connector uses, which is **info@gavelling.com** from 16 Dec 2026 (owner: "Connect info@ instead"; it was Peter's petizakhar@gmail.com before). Peter reviews and sends each one himself. Never sent through Resend or `email_outbox`: Resend's Acceptable Use Policy forbids cold outreach and scraped addresses and can close the account that carries all of Gavelling's mail. One email only, no follow-ups unless they reply. A drafted listing gets `listing_meta.outreach = {"drafted_at": "<timestamp>", "to": "<address>", "via": "gmail_draft"}`, which the daily listings job keeps.

## The daily outreach job

- Before drafting, check the Gmail connector's account: a draft's sender must be info@gavelling.com. If it is any other address, draft nothing and say so.
- Up to 20 drafts a day. Picks upcoming listings (not archived, not on the blocklist, last day today or later) whose `contact_email` is their own (never info@gavelling.com or wearegavelling@gmail.com) and that have no `listing_meta.outreach`. Conferences starting furthest out come first; anything starting within 45 days goes last. Spread countries: at most 4 from one country a day.
- One draft per conference, plain text, the template below, fields filled from the listing. Then stamp `listing_meta.outreach` on that listing (a plain update of `listing_meta`, nothing else).
- Listings with no email but an Instagram are not drafted; the report lists the next 10 of them (acronym and Instagram link) for Peter to message by hand.
- The report: how many drafted, to whom, how many are left with an email, and anything skipped and why.

## The template (owner, 16 Dec 2026: short, three bullet points, sounds like us, not like AI)

Fields: `{ACRONYM}`, `{YEAR}` (the start year), `{city}`, `{link}` (https://gavelling.com/conferences/<slug>). No em or en dashes, no "best of luck", nothing else added.

**Subject:** {ACRONYM} {YEAR} on Gavelling

Hi {ACRONYM} team,

We listed {ACRONYM} {YEAR} on Gavelling so students looking for conferences in {city} can find you: {link}

We'd love to work with you on this year's edition:
- The page is yours for free. Reply with the email you signed up with and we'll hand it over
- You can open applications on it and take payments straight to your own account, no fees
- Your chairs get live committee rooms on the conference days

If you'd rather we take the page down, just say and it's gone.

Peter
Gavelling

## When they reply

- **Claim:** find their account (`profiles.email`), then `select transfer_listing_to_organiser('<conference id>', '<user id>')`. It sends them one email and keeps their address as the contact.
- **Fix:** correct the listing through `upsert_gavelling_listing` with the conference's `id`.
- **Take it down:** `select set_gavelling_listing_hidden('<conference id>', true)`; the daily job never brings it back.
