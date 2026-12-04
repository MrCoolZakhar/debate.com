# Email Design

The one look for every automatic email Gavelling sends, to participants and to organisers. It replaces the banner, logo, emblem, flag and lockup layout of `gavelling_email_html`. The newsletter (`scripts/newsletter/build.py`) is the reference. Samples: `scripts/email-redesign/samples.py` writes five emails to `scripts/email-redesign/out/`.

Status: proposal for the owners. Nothing here is applied; the database side is listed at the end and is done by the owners' chat.

## Why

A 60 day audit found:

- Transactional emails carry 5 to 7 images (banner, logo, committee emblem, flag, Gavelling lockup) and 12 to 16 KB of HTML, with no preheader. Some banners are linked through `/storage/v1/render/image/`, a paid transformation we do not use.
- Opens are not measured. Clicks are measured only for campaigns (November newsletter 3.3% CTR, December 0.6% so far).
- Organiser load: median 1 email a week, p90 4, maximum 41. The drivers are broadcasts that also reach organisers, "N applications waiting" digests, instant chair and secretariat applicant emails, checkmark setup nudges and the sponsor list. `payment_available` is about 2.5 emails per person.
- 17,044 addresses are opted out, and four different sender display names are in use.

## Principles

1. Light. Under about 8 KB of HTML, one 560px column, inline styles, no web fonts.
2. At most 2 images. An image must carry information: the conference logo so people know whose email it is, or the flag of the seat. Never decoration, never a banner unless the email truly needs one.
3. No Gavelling lockup image. The word "Gavelling" in text sits in the footer.
4. Images are hosted on gavelling.com (or the public `og-cards` and `listing-images` buckets), never through `/storage/v1/render/image/`.
5. One job per email, one bold underlined link to do it. No buttons in transactional email; the newsletter keeps its single feedback button.
6. Plain, warm copy. No em dashes, no triads of short fragments, sentence case buttons, Title Case titles.
7. Facts go in a cream card, not in prose.

## Layout and Tokens

Taken from the newsletter, unchanged.

| Part | Value |
|---|---|
| Page | white, 560px centred column, 28px 16px outer padding, Arial |
| Ink / soft ink | `#1C1410` / `#4A4238` |
| Eyebrow | 12px bold uppercase, 0.1em tracking, gold `#8A6414` |
| Headline | 34px bold, line 1.12, ONE accent word in Georgia italic, `#B6871F` (28px under 600px) |
| Intro / body | 16px / 15px, line 1.55 to 1.6, soft ink |
| Links | bold, underlined, forest `#1B3828` |
| Images | rounded 18px, 560px wide at most |
| Facts card | `#F6F1E4`, radius 18px, 22px 26px padding, label 12px bold gold, value 16px bold ink |
| Sign-off | "Peter and Christian, Founders of Gavelling" on participant emails; organiser digests end "The Gavelling team" |
| Footer | thin `#ECE5D6` rule, 12px muted `#8C7E6E`, "Gavelling" in text, why you got this, Unsubscribe |

Order of an email: small conference logo (optional, 44px), eyebrow, headline, one or two lines of copy, facts card (optional), one link, sign-off, footer.

## The Preheader Rule

Every email has a hidden one-line notification, written as the news itself and never as "View this email". It is followed by the invisible filler (`&#847;&zwnj;&nbsp;` repeated 120 times) so the inbox preview never runs into the heading. It mirrors the subject without repeating it. Under 90 characters.

- Allocation: "You'll represent Spain in UNODC at LIMUN 2027"
- Accepted: "You're in: LIMUN 2027 accepted your delegate application"
- Payment: "Your LIMUN 2027 fee of EUR 105 is ready to pay, due 12 Jan"

The template takes `preheader` as a required field; a template without one fails to save.

## Every Automatic Email

Images: L = conference logo, F = flag or committee emblem, none = text only. Verdict: keep, merge into X, drop, digest.

### Participants

| Event | Who gets it | New subject | New preheader | Images | Verdict |
|---|---|---|---|---|---|
| application_received | applicant | LIMUN 2027: we have your application | Your delegate application is in and under review | L | keep |
| draft_reminder | applicant with an unfinished application | Your LIMUN 2027 application is waiting | You are a few answers away from sending it | L | keep, one reminder only |
| application_accepted | applicant | You're in: LIMUN 2027 accepted you | You're in: LIMUN 2027 accepted your delegate application | L | keep |
| application_rejected | applicant | An update on your LIMUN 2027 application | LIMUN 2027 could not offer you a place this time | none | keep |
| payment_available | accepted people | Your LIMUN 2027 fee is ready to pay | Your LIMUN 2027 fee of EUR 105 is ready to pay, due 12 Jan | L | digest: one email per person for everything owed, one reminder |
| payment_received | payer | Payment received for LIMUN 2027 | EUR 80 received. Your receipt is attached | none | keep (receipt) |
| fee_waived | person | Your LIMUN 2027 fee is waived | You owe nothing for LIMUN 2027 | none | merge into payment_received |
| aid_approved / aid_denied | applicant | Your financial aid decision for LIMUN 2027 | Your aid request for LIMUN 2027 has an answer | none | keep, one template |
| allocation_assigned | delegate | You'll represent Spain in UNODC | You'll represent Spain in UNODC at LIMUN 2027 | L, F | keep |
| press_allocation_assigned | press seat | You're press at LIMUN 2027 | Your press seat at LIMUN 2027 is confirmed | L | merge into allocation_assigned |
| co_delegate_assigned | delegate | Meet your co-delegate for LIMUN 2027 | You share Spain in UNODC with Ana Costa | none | merge into allocation_assigned |
| delegation_allocations | delegation leader | Your delegation's seats at LIMUN 2027 | 6 of your 8 seats are placed | none | keep, opt in |
| allocation_changed / swapped / removed | delegate | Your LIMUN 2027 seat changed | Your seat is now France in UNHRC | L, F | keep, one template |
| pledge_received, spot_received, spot_lost | leader or member | Delegation update for LIMUN 2027 | 2 delegation spots are paid | none | merge into one "Delegation update" |
| added_to_delegation / removed_from_delegation | member | You joined (or left) Oxford MUN: LIMUN 2027 | Oxford MUN now lists you as a delegate | none | keep |
| not_attending / attendance_restored | person | Your LIMUN 2027 attendance changed | You are marked as not attending | none | keep |
| documents_published | delegates | The LIMUN 2027 study guide is up | Your UNODC study guide is ready to read | L | keep |
| document_shared, document_return_requested | person | New document for LIMUN 2027 | Your chair shared "Position Paper Guide" | none | keep |
| document_return_accepted / sent_back | author | Your position paper: accepted (or sent back) | Your position paper for UNODC was accepted | none | keep |
| document_return_reminder, position_paper_due | delegate | Position paper due 10 Feb | Your UNODC position paper is due in 3 days | none | keep, one reminder |
| chair_assigned, committee_chair_invite, session_chair_invite | chair | You're a chair at LIMUN 2027 | You chair UNODC at LIMUN 2027 | L | merge into one template; reminders drop to one |
| organizer_invite | invitee | Join the LIMUN 2027 team | You are invited to help organise LIMUN 2027 | L | keep, one reminder |
| session_join_invite | delegate or chair | Your UNODC room is open | Your room code is ready for LIMUN 2027 | none | keep |
| request_reply | asker | LIMUN 2027 answered your question | The team replied to "Visa letter" | none | keep |
| import_join_invite | imported person | LIMUN 2027 registered you on Gavelling | Claim your place at LIMUN 2027 | L | keep, one reminder (not three) |
| awards_open | chairs | Nominations are open for UNODC | Pick your award winners by 22 Feb | none | keep |
| award_received | recipient | You won an award at LIMUN 2027 | Best Delegate, UNODC, LIMUN 2027 | L | keep |

### Organisers

| Event | Who gets it | New subject | New preheader | Images | Verdict |
|---|---|---|---|---|---|
| new application (instant) | organisers | n/a | n/a | n/a | drop, goes into the daily digest |
| application digest ("N waiting") | organisers | LIMUN 2027: 6 applications waiting | 6 applications, 2 questions and 3 payments need you | L | digest: the one daily email |
| new chair or secretariat applicant (instant) | organisers | n/a | n/a | n/a | drop, goes into the daily digest |
| request_received | organisers | n/a | n/a | n/a | drop, goes into the daily digest |
| payments to review | organisers | n/a | n/a | n/a | digest, same daily email |
| checkmark setup nudges | organisers | Your LIMUN 2027 setup: 5 of 7 done | Two steps left before your checkmark | L | digest: weekly "Your setup" |
| sponsor list | verified organisers | n/a | n/a | n/a | merge into the weekly "Your setup" as one line, sent once |
| broadcast to organisers | organisers | as written | as written | none | keep, skip anyone emailed in the last 7 days |
| chair, secretariat and staff invite reminders | invitees | one reminder | Your invite is still open | none | keep, one reminder |
| payment reminders to participants | participants | n/a | n/a | n/a | digest (see payment_available) |
| daily and monthly platform report | team inbox | unchanged | unchanged | none | keep, internal |

## Organiser Cadence

- At most ONE operational email an organiser gets in a day, per conference group.
- The daily digest (sent at 08:00 in the conference's time zone, only when something is waiting) lists applications, chair and secretariat applicants, questions and payments to review. Nothing instant, except an invite response.
- Setup nudges and the sponsor list become one weekly "Your setup" email: checkmark progress, the next step, the sponsor list as a single line (once).
- Broadcasts skip anyone who received any email from us in the last 7 days; they land in the next digest instead.
- Payment reminders become one digest per person: everything owed, one link, at most 2 reminders per fee.
- The existing cap of 2 emails per address per rolling hour stays as the safety net, not the plan.

## Deliverability

- One sender display name: "Gavelling", from peter@mail.gavelling.com. Reply-to stays the conference contact where it exists.
- `List-Unsubscribe` and one-click unsubscribe kept on every email that is not a receipt.
- Reject placeholder and role addresses at queue time (example.com, test, noreply, malformed domains) before they cost a bounce.
- Retry Resend 408 and 5xx with backoff instead of marking the row failed.
- The 17,044 opted-out addresses stay suppressed; the digest design means fewer reasons to opt out.

## Measurement

A Resend webhook (delivered, opened, clicked, bounced, complained) writes one row per event into an `email_events` table keyed by the outbox row id. The weekly report reads it: delivery, bounce and complaint rates for every email key, clicks per link. Opens are indicative only (Apple Mail Privacy Protection), so decisions rest on clicks and on the action taken (applications reviewed, fees paid). No tracking pixel of our own; Resend's is enough.

## What Needs Supabase Work

Done by the owners' chat, never by a Claude Code run.

- `gavelling_email_html` and `email_outbox_fill_body_html_v2`: render the new layout, require a preheader, add the invisible filler, drop the lockup and emblem images, cap at 2 images, rewrite any `/render/image/` URL to the plain public URL.
- `queue_organizer_reminder_emails`: become the daily digest, absorbing chair and secretariat applicants, questions and payments to review; the instant applicant emails stop.
- `send-setup-nudges` (edge function) and `queue_sponsor_list_emails`: one weekly "Your setup" email, sponsor list as one line, sent once.
- `queue_payment_reminder_emails` and `queue_payment_pending_reminders`: one digest per person, at most 2 reminders per fee. Money functions go to Christian's chat first.
- `queue_email_campaigns_tick` and `admin_email_conference_organisers`: skip anyone emailed in the last 7 days.
- `send-emails` (edge function): single sender name, retry 408 and 5xx, reject placeholder addresses, keep `List-Unsubscribe`.
- New: the Resend webhook edge function and the `email_events` table.
- `defaultEmails.ts` and `emailEvents.ts` copy: mirror the new subjects and preheaders (a client change after the database is live).
