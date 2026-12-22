<!-- Full current rules for this area (moved from AGENTS.md on 22 Dec 2026). Short version: .claude/rules/live-sessions.md. Older history: docs/history/. -->

## FEATURE: MODERATED CAUCUS

### How it works
- Accepting a moderated caucus motion: MotionsModal calls onCommitteeUpdate with phase='moderated-caucus', the caucus object, pendingMotions=[], caucusQueue=[], currentSpeaker=null. speakersList is PRESERVED (plus an interrupted GSL floor holder with time left back at its front, see MOTIONS MODAL).
- The `caucus` JSONB stores type, purpose, motionLabel, totalTime, remainingTime, totalStartedAt, speakingTime, speakerTimeRemaining, currentSpeaker (a string), proposedBy, spokenCountries. `ModeratedCaucusMain` draws it; `handleNextCaucusSpeaker` advances through caucusQueue and updates the JSONB + current_speaker.

### Rules
- `caucusPanelLocked` keeps the GSL panel from flashing during the transition (true when the phase becomes 'moderated-caucus', false when it ends); aside condition `caucusPanelLocked || committee.caucus?.type === 'moderated'`. `caucusLoading` shows the loading screen.
- DO NOT call clearCurrentSpeaker when entering a caucus (it races `nextSpeakerInDB`); MotionsModal's onCommitteeUpdate with currentSpeaker null is sufficient.
- `caucusRollCallCommittee` sets speakersList=caucusQueue and currentSpeaker=null so the GSL speaker never shows in the caucus panel. Queue mutations and `handleNextCaucusSpeaker` use structural=true.
- **Capacity** = `caucusQueueCapacity(liveTotal, speakingTime, queue.length, currentSpeakerLiveRemaining)`: a delegate fits whenever committed time is below the live remaining total. The motion card, raise form and loading screen show the same count. A refused add shows ONE glass card (`notifyCaucusQueueFull`, key `caucus-queue-full`); a full caucus's `CaucusAddSpeakerInput` is `disabled` and re-enables when room appears.
- Notification cards (`src/lib/sessionNotifications.ts`, `NotificationStack.tsx`): TTL cards leave on their own, the x is always the hit target, a re-raised key refreshes one card (`dismissIfUnchanged`), hover or focus holds the TTL. `NOTIFY_TTL.notice` 4 s, `NOTIFY_TTL.chat` 5 s; GSL requests 60 s, broadcasts sticky.
- **On deck in a caucus**: with nobody on the caucus floor and a non-empty queue, `caucusQueue[0]` is drawn on the floor at `capSpeakerSlot(speakingTime, liveTotal)`; nothing is written. Start calls `handleStartCaucusOnDeck` (Moderator, quorum, not ended / suspended, total left): optimistic seat + both clocks with ONE stamp, `updateCaucusInDB` (`currentSpeaker`, `speakerTimeRemaining`, `remainingTime`, `totalStartedAt`), `removeFromCaucusListInDB`, and ONE current_speaker update that seats and starts. Next on deck never skips them.
- **The last speaker's clock is capped** to what the caucus has left (`capSpeakerSlot` on Next / Start / Restart, and `handleToggleTimer` caps again). The slot given is persisted as `caucus.speakerTimeRemaining`, and speaking time is computed against THAT slot plus extra time.
- **The TOTAL is speaking time: it stops when the speaker clock reaches zero.** The speaker tick only raises `speakerExpiredRef`; an effect keyed on `timerRunning` re-anchors the caucus once (`remainingTime` read at the speaker's zero, `totalStartedAt` null, non-structural) and parks the speaker row at 0. Every reader uses `moderatedCaucusRemainingNow(caucus, time_remaining, started_at)`, which caps the total at the running speaker clock's zero, so all surfaces stop together before the write lands. The organiser live wall reads the uncapped `caucusRemainingNow` and follows once the write lands.
- **A caucus paused at 0:00 ends on its own** (25 Oct 2026): the expiry effect also ends a moderated caucus whose total is paused with under `CAUCUS_PAUSED_SPENT_BELOW` (1) second, through `endModeratedCaucusIfAnchorUnchanged` with a null anchor (conditional on the row still paused under 1 s, so an Extend from another device is never ended), Moderator device only, `isFresh()`-gated, the floor speech logged once.
- **The stop-at-zero writes are conditional and ordered** (`reanchorCaucusAtSpeakerZero`): `updateCaucusIfUnchanged` (only while `caucus->>currentSpeaker` and `caucus->>totalStartedAt` still match) and `stopSpeakerAtZeroIfUnchanged`, on the one per-committee chain. The same re-anchor runs once per load and once on gaining the gavel when the total runs and the speaker clock is already at 0 (Moderator device only).
- **The Starting caucus splash is keyed on the caucus IDENTITY** (`src/lib/caucusIdentity.ts`: proposer, type, purpose, label, tour stamp, `caucus.acceptedAt` written at accept), never `totalTime`: Extend just adds time with the floor mounted (owner, 23 Oct 2026), a reload never replays it, and an identity change while still in a caucus stops and reseats the speaker clock.
- **Extend** (the total bar's button, Moderator only, not in a Tour de Table) opens the shared `ExtendTimePopover` (see GSL → the popovers); `handleExtendMod` re-anchors the TOTAL at `caucusSeconds + addSecs`, armed iff the speaker clock runs, exactly as before.
- Ending a moderated caucus (End, expiry, Next past the total) clears the caucus queue rows (`clearCaucusListInDB`; expiry only once the end landed), never the GSL.
- Ending a moderated caucus (End or expiry) logs the floor holder's speech through `logFloorSpeechOnCaucusEnd` → `logFloorSpeech`. Ending a Consultation logs the floor holder through `logTimedSpeech` with the same `cowTurnKey` as `handleCowTap`.
- `CaucusProposer` (round flag + name, a gavel disc for `__chair__`) draws who raised it. Presentation only.

### What happens when caucus ends
- phase → 'speakers-list'; caucus → null; caucusQueue → []; speakersList → UNCHANGED; currentSpeaker → null.

## Later notes kept from the long form

- The total bar's Extend opens the shared `ExtendTimePopover` (a `DraggablePopover` like Add time, z 40 / 41, sticky, closes with the caucus identity, suspend or end). The maths in `handleExtendMod` is unchanged. A Tour de Table hides the total bar and so has no Extend.
