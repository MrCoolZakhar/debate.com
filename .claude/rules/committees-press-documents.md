---
paths:
  - "src/app/manage/*/{committees,documents}/**"
  - "src/app/conferences/*/{press,papers}/**"
  - "src/components/CommitteeEditorModal.tsx"
  - "src/lib/{slotGroups,press,pressOutlets,positionPapers,studyGuideFiles,conferenceDocuments,conferenceAssets}.ts"
---

# Custom Committees, Press and Documents

- **Custom and press committees.** `src/lib/slotGroups.ts` is the contract for groups and crests.
- **The committee pop-up** (`CommitteeEditorModal`, Peter, 30 Dec 2026, after The Horizon MUN could not see their people on a phone or a laptop). The list of people is ALWAYS in view when somebody is added: check 390x844, 375x667, 1366x650 and 1280x600 after any change.
  - From 900px: set-up card on the left, the people on the right, Chairs as a third card slightly attached under them. Below 900px: tabs Details / Members / Chairs, and the main button leads to the next one.
  - Name and short name share a line; topics are one-line rows, never shown twice; no big preview, no step numbers; instructions sit behind an "i".
  - ONE add box takes a typed name or a pasted list. Bundles and parliaments are small chips (30px), never cards.
  - A custom committee named after a parliament picks it by itself (`parliamentForName`: whole names only, small typing slips forgiven, so "Log Sabah" is Lok Sabha). A new parliament needs its `aliases`.
- Press committees are live: seat holders, chairs and accepted observers get the Press Desk (`/conferences/[slug]/press`, noindex, read only; never chat, feedback, scores, notes, votes or settings).
- Press seats and chairs send releases through `send_press_release`: 600 characters, an optional image, 3 per person per conference in any 24 hours, only during the conference's days (owner, 23 Oct 2026; the Press Desk hides the form outside them; the database check, scratch-conference-rooms.sql C6, is applied), one `session_broadcasts` row per open room with `source = 'press'`, shown in Everyone and never as a chair card.
- No chat or DMs with the press.
- Applied 23 Oct 2026 (owner approved), `scratch-press-and-parties.sql`: the reporter picks the rooms (all open non-press rooms by default; the press room is never a target or counted), a press seat's release waits for a press chair's approval while the per-conference switch is on (default on; press chairs and organisers flip it and approve or reject on the Press Desk; a pending release counts toward the 3, a rejected one gives it back), the desk lists the reporter's own releases, "Join the press room" during the conference days, release photos cannot be deleted once used, "Your room is live" sends a press seat to the Press Desk, and a press seat's allocation email is `press_allocation_assigned` instead of `allocation_assigned` (`queueAllocationEmails`).
- Custom-committee rooms carry each seat's party colour and short name (`delegates.group_color` / `group_short`, the same file): `SeatCircleFlag` draws a party-colour disc with the short name when there is no crest, and `SeatGroupTag` shows the short name on the chair sidebar, the roll call and the delegate phone.

- **The Documents page** (`/manage/[slug]/documents`, Peter's drawing of 23 Dec 2026): one small card per committee with the papers in as the one big number, and a last column with Things to Do (only when something waits) and Other Documents. "Add a file" at the top adds to that column.
- Committee settings are ONE verified write, `save_committee_documents`.
- A study guide follows its release date only: no Publish or Unpublish.
- Resubmitting is always allowed; a replaced position paper goes back to `submitted` (a trigger).
- `conference_committees.pp_required` (Mandatory Submission, default off, saved through `save_committee_documents`) shows a delegate's unsent paper as Required and "Missing" on the rosters; with papers closed a delegate with no paper sees no paper tile or card.
- Conference documents (private buckets, PDF / Word / JPG / PNG, 10 MB, signed URLs made inside the click) are removed, never deleted once copies were sent back.
- The five document emails are sent ONLY by the server; `defaultEmails.ts` mirrors their copy word for word.
- Every committee is on the one page, no pager. Papers in counts countries given to somebody (one paper a country); a failed read never shows as zero.
- **Adding a chair** has one box, `AddChairPopup` (Committees, Team, Allocations; `AddChairPanel` inside the committee editor): a name finds the accepted chairs, an email becomes an invite. Whoever is added gets `chair_assigned`.
- Email attachments: 10 files and 10 MB per email, this conference's files only; the outbox trigger is the real check.
- Every template saves its files on `email_templates.attachments` (automatic emails since prompt 133, builder templates since prompt 144: the same Attachments row, picker and limits, saved as they change through the template save, a verified write that keeps the old list and shows the sentence on a refusal, an empty list saves null; a saved template opens with its chips and each send still passes them).
- Each attachment keeps its own bucket: `conference-documents` or `study-guides` (a committee study guide, path under this conference's id; "From your documents" lists Additional Documents and Study Guides).
- The outbox copies a template's files into every row queued with that template_id, and send-emails v19 sends those rows one by one.
- The client automatic senders pass the enabled template's id even when it sends our default wording.
- Application file answers (question type file_upload, 8 Nov 2026): private bucket application-uploads, path <conference>/<user>/<question>/<uuid>-<name>, the answer is that path; opened only through /files/application/<application>/<question> (signs on open for the applicant or the conference's organisers); one file per question, PDF, Word, JPG or PNG, 10 MB.
- Signed-out applicants upload to <conference>/drafts/<browser token>/... (add only, never readable until it is an answer on their own application; rule application_upload_mine).
