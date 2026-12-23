<!-- Full current rules for this area (moved from AGENTS.md on 22 Dec 2026). Short version: .claude/rules/live-sessions.md. Older history: docs/history/. -->

## FEATURE: SUSPEND DEBATE

### How it works
- Motion passes (or an organiser broadcast pauses the room) → the floor speech is logged (`logFloorSpeech`) and the floor is cleared (`clearCurrentSpeakerIfUnchanged`); a GSL floor holder with time left goes back to the front of the GSL and is HELD with the time they had left instead of logged (`src/lib/gslFloorReturn.ts`, see GSL), so after the resume they finish the same turn → `suspendDebateInDB` reads the row fresh and writes ONE update: `suspended_at` (database clock), `phase='adjourned'`, and the caucus with its TOTAL frozen at the live value and NOBODY on its floor (`freezeCaucusForBreak` = `pauseCaucusLive` + `currentSpeaker: null`, `floorSince: null`; queue rows kept). Conditional on `ended_at is null`, `suspended_at is null` and the phase it read; then `pauseSpeakerClockLive`. Resolves true when the committee IS suspended afterwards, false otherwise (an ended committee can never be suspended); on false the caller rolls back. The optimistic suspend in MotionsModal and the broadcast pause null `caucus.currentSpeaker` locally too.
- The chair page stops its own speaker tick whenever `sessionSuspended` or `sessionEnded` turns on.
- Chairs see a two-tab overlay (Suspend View + Session View); delegates see a waiting screen. "Resume Session" → `claimResumeSession` (first chair wins) → `startResumeRollCall` → phase='pre-session', suspended_at=null; chairs take roll again; delegates wait until the phase leaves pre-session. Co-chairs see "{name} is resuming…".

### Resuming is TWO writes against the `resuming_chair` latch, and BOTH can fail
- `resuming_chair` is an **atomic one-shot latch**. `claimResumeSession` writes it only `.is('resuming_chair', null)`; `startResumeRollCall` is the only thing that clears it on the success path. **NEVER weaken that `.is(..., null)` guard.** The fix for a stuck latch is an explicit release or take-over, never a looser claim.
- `startResumeRollCall` returns `Promise<boolean>` and the caller **MUST** check it (false on error AND on a zero-row update). If the claim landed and this write silently failed, no chair could ever resume.
- `releaseResumeClaim(committeeId, chairName, code, chairSuffix?)`: compare-and-swap `.eq('resuming_chair', chairName)`, clears the latch ONLY if it still names you. `runResumeRollCall` calls it when the roll-call write fails, rolls the optimistic phase / suspendedAt back and shows `session_resume_failed` / `session_resume_failed_locked`.
- `takeOverResumeClaim(committeeId, fromChairName, toChairName, code, chairSuffix?)`: CAS from a stale holder to you; two racing take-overs produce exactly one winner.
- **`alreadyMine` self-heal**: a chair who reloads mid-resume already holds the latch and goes straight to the second write. Only the chair NAMED in the latch takes that path.
- Lost the claim → refetch the real row: the winner finished → drop out of suspension; the latch is ours → finish the job; otherwise render "{name} is resuming…".
- **Take-over affordance**: `foreignResumeLatch` starts a 12 s timer when ANOTHER chair holds the latch; after it the co-chair gets `session_resume_takeover` → `handleTakeOverResume`.
- **All three latch writes also require the committee to STILL be suspended**: `suspended_at is not null` and `ended_at is null`, and `startResumeRollCall(..., chairName)` adds `resuming_chair = chairName`. On false `runResumeRollCall` refetches first: no longer suspended → adopt the row; latch names someone else → `session_resume_lost`; otherwise release and report.
- **Latch ownership is per DEVICE for a same-name chair**: `markResumeClaim` / `resumeClaimIsMine` (`localStorage gavelling-resume-claim:<CODE>` = the `suspended_at` it claimed). Without the marker a same-name latch renders as another chair's.

### Rules
- ONLY clear suspended_at by setting the phase back to pre-session via `startResumeRollCall`.
- Going absent during the resume roll call does NOT remove delegates from the GSL (`phase='pre-session'` guard). Absent delegates leave the GSL when Begin Session is pressed.
- **Begin Session restores a paused caucus**: `RollCallPanel` calls `beginSessionAfterRollCall`, which in ONE update conditional on `phase='pre-session'` opens the caucus's own phase (still paused) when a caucus with time left is stored, or `speakers-list` with `caucus` null and the caucus queue rows cleared. A running anchor left by old code is paused at its live value; a caucus with no time left is dropped. `handlePhaseChange` mirrors the decision optimistically. Caucus data must never survive into `speakers-list`.
- speakersList, chat, documents and messages are PRESERVED through suspend / resume; caucusQueue is preserved while a paused caucus is restored.

### How long a suspended STANDALONE room is kept
- `delete_expired_committees()` (pg_cron hourly, conference rooms never) deletes a suspended room `SUSPENDED_DEBATED_KEEP_HOURS` (72) after `suspended_at` when it held debate (`committee_held_debate(id)`), else `SUSPENDED_KEEP_HOURS` (36); a live room 24 h after its last activity; an ended one at `expires_at`. The numbers are mirrored in `src/lib/roomRetention.ts`: change both together. The chair is told before it happens (`motions_suspend_kept_until`, `session_suspended_kept_until`, through `roomKeptUntil`, which returns null for a conference room).

## Later notes kept from the long form

- speakersList is PRESERVED through suspend/resume cycle; an interrupted GSL floor holder with time left goes back to the FRONT of the GSL (18 Oct 2026, `src/lib/gslFloorReturn.ts`, see motions-modal.md), so after the resume roll call they are on deck again (an organiser pause does the same), HELD with the seconds they had left and resumed as the same turn (`settings.gslHeldFloors`, see gsl.md); if they are absent at Begin Session the GSL drops them and the held part is logged once by the chair page's orphan check
