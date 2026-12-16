# Listings outreach email

One email per Gavelling listing that has its own `contact_email` (owner, 22 Oct 2026; rewritten 16 Dec 2026). Written as a Gmail draft in the account the Gmail connector uses, which is **info@gavelling.com** from 16 Dec 2026 (owner: "Connect info@ instead"; it was Peter's petizakhar@gmail.com before). Peter reviews and sends each one himself. Never sent through Resend or `email_outbox`: Resend's Acceptable Use Policy forbids cold outreach and scraped addresses and can close the account that carries all of Gavelling's mail. One email only, no follow-ups unless they reply. A drafted listing gets `listing_meta.outreach = {"drafted_at": "<timestamp>", "to": "<address>", "via": "gmail_draft"}`, which the daily listings job keeps.

## The daily outreach job

- Before drafting, check the Gmail connector's account: a draft's sender must be info@gavelling.com. If it is any other address, draft nothing and say so.
- **No links in the email at all** (owner, 16 Dec 2026). The Gmail connector rewrites every link, even plain text like gavelling.com/..., into a google.com/url redirect, which looks like spam. So the email names Gavelling and tells them what to search; the call is booked by reply. The calendar link may live in info@'s Gmail signature if Peter adds one there; drafts are made with `includeSignature: true`.
- 10 drafts a day for the first week (from 17 Dec 2026), then 20. Picks upcoming listings (not archived, not on the blocklist, last day today or later) whose `contact_email` is their own (never info@gavelling.com or wearegavelling@gmail.com) and that have no `listing_meta.outreach`. Conferences starting furthest out come first; anything starting within 45 days goes last. Spread countries: at most 4 from one country a day.
- One draft per conference, the template below (with its two bold phrases), fields filled from the listing. Then stamp `listing_meta.outreach = {"drafted_at": now, "to": <address>, "via": "gmail_draft_info"}` on that listing (a plain update of `listing_meta`, nothing else).
- Listings with no email but an Instagram are not drafted; the report lists the next 10 of them (acronym and Instagram link) for Peter to message by hand.
- The report: how many drafted, to whom, how many are left with an email, and anything skipped and why.

## The template (owner, 16 Dec 2026: short, three bullet points, sounds like us, not like AI, a bit salesy)

Fields: `{ACRONYM}`, `{YEAR}` (the start year), `{city}`. No em or en dashes, no links, nothing else added.

**Subject:** {ACRONYM} {YEAR} on Gavelling

Hi {ACRONYM} team,

We've listed {ACRONYM} {YEAR} on Gavelling, the #1 MUN platform in the world with over 1,200 conferences, so students looking for conferences in {city} can already find you.

We'd love to work with you on this year's edition, and all of this is free:
- The page is completely yours. Reply with the email you signed up with and we'll hand it over, so you can customise it further
- Take your applications on it and you show up much better on Google and ChatGPT when delegates search for you, you'd be surprised how many applications come in that way
- If you are already taking applications, you can import them and nobody has to apply twice. You can also run your committees live on Gavelling, with your chairs on a laptop or iPad and your delegates on their phones

Happy to walk you through it on a quick call. Just reply with a time that works for you.

**Bold** (owner, 16 Dec 2026): exactly two phrases, "the #1 MUN platform in the world with over 1,200 conferences" and "all of this is free". The draft is made with `htmlBody` (the text above, lines joined with `<br>`, those two phrases in `<b>`) AND `body` (the same text, plain, no markup), plus `includeSignature: true`. No links anywhere.

(no sign-off in the body: info@'s default Gmail signature, "Happy Gavelling, Peter Zakhar" with the Gavelling picture, is added by `includeSignature: true`)

(Peter's wording, 16 Dec 2026. "Over 1,200" is the public conferences on Gavelling that day; raise it only when the public count passes the next hundred.)

## Bounces (owner, 16 Dec 2026)

Every run first handles bounces, then drafts.

- Find them in info@ with `search_threads`, query `in:anywhere newer_than:30d (from:mailer-daemon OR from:postmaster OR subject:"Delivery Status Notification (Failure)" OR subject:"Undelivered Mail" OR subject:"Mail delivery failed" OR subject:"Returned mail")`. `in:anywhere` includes Trash, so Peter may delete them (Gmail keeps Trash 30 days). Only PERMANENT failures count (Failure, Undelivered, Address not found, 550, domain not found, mailbox full for good); a "Delay" or "temporary problem" notice is ignored.
- The failed address is the `toRecipients` of OUR sent message in the same thread (more reliable than parsing the notice). Its listings are the ones whose `listing_meta->'outreach'->>'to'` is that address. Skip a bounce already handled (`listing_meta->'outreach'->'bounced'` already holds that address).
- For each bounced address, on every listing that had it:
  - add it to `listing_meta.bounced_emails` (an array the listings job must never write back as `contact_email`) and to `listing_meta.outreach.bounced` (array), with `outreach.bounced_at = now()`;
  - set `contact_email = 'info@gavelling.com'` (the column is NOT NULL; our inbox is what every listing without its own address carries);
  - look for a new general address (the conference's own website contact / about / imprint pages, then its mymun conference page; same rules as the email search: seen word for word, the conference's own, never a person's, never a bounced one);
  - found: set `contact_email` to it, make a fresh draft to it (the template, bold, signature) and set `outreach.drafted_at = now()`, `outreach.to` = the new address (keeping `bounced`);
  - not found: leave it on info@gavelling.com; it joins the Instagram list.
- The report lists each bounce: listing, bad address, and the new address drafted or "none found".

## When they reply

- **Claim:** find their account (`profiles.email`), then `select transfer_listing_to_organiser('<conference id>', '<user id>')`. It sends them one email and keeps their address as the contact.
- **Fix:** correct the listing through `upsert_gavelling_listing` with the conference's `id`.
- **Take it down:** `select set_gavelling_listing_hidden('<conference id>', true)`; the daily job never brings it back.
