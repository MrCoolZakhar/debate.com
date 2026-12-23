---
paths:
  - "src/app/{chair,delegate,advisor,voting,join,create}/**"
  - "src/lib/{committeeService,sessionSync,sessionClient,serverClock,writeStatus,offlineResilience,pendingRollCall,pendingRoomWrites,floorSpeech,gslFloorReturn,caucusIdentity,caucusExpiryWrite,motionFlight,motionLog,scoring,sessionScoreboard,sessionHistory,settingsStore,useSettingsSync,settingsEcho,committeeFlags,docNames,floorName,documentFlow,voteState,deviceVoting,votingPhaseUnload,seatClaims,seatAdmission,delegateAllowance,gavelDevice,chairDeviceClaims,useChairDeviceLock,useSessionAccess,roomRetention,roomOrderQueue,commentDockSync,feedbackEdit,seatName,types}.ts*"
  - "src/lib/{chat,broadcast,session}*"
  - "src/lib/advisorBoard/**"
  - "src/components/{MotionsModal,DocumentsModal,RollCall,ChatPanel,SettingsPanel,FeedbackLogPanel,Chair,Commenter,Sidebar,Scoreboard,Speaker,Seat,Quorum,Agenda,Floor,Gavel,Committee}*"
  - "src/components/{chat,chairConsole,chairRole,delegate,dock,documents,motions,scoreboard,settings,crisisRoom}/**"
---

# Live Sessions

A chair runs a real room from this code, often on bad Wi-Fi. A regression here is public within seconds. These are the rules; the full behaviour of each part is in `docs/sessions/<area>.md`: read that file before changing that part. Rule numbers are cited in code comments, so never renumber them.

Peter does not want the chair console or the delegate phone redesigned. Improve parts; keep the layout.

## Core rules
- **RULE 1. The speakers' list and the caucus queue never mix.** `speakersList` (GSL) is permanent: no motion wipes or reorders it. The one write is putting an interrupted speaker back at its front (`gslFloorReturn.ts`), with the seconds they had left, as one speech. `caucusQueue` is temporary and cleared when the caucus ends.
- **RULE 2. The current speaker is not in the list.** Next pops the first delegate into the `current_speaker` row, shown as #1. They are never re-added while they hold the floor.
- **RULE 3. The speaker clock is its own `useState`.** Its tick never calls `setCommittee` or `updateLocal`.
- **RULE 4. All realtime goes through `startSessionSync`.** One sequence counter per slice (never one shared counter), dirty slices fetched once, a failed read is null and never applied. A fetch older than a local write is never applied over it. The Moderator ignores echoes for 3 s after a structural write; a Commenter never does. Ticks never set `localUpdateTime`. Automatic Moderator writes check `isFresh()` first.
- **RULE 5. Optimistic first, then checked.** `updateLocal()`, then the database write through `runWrite`, which reports whether it landed. Never await a write before updating the screen, except when the real row id is needed. Phase and caucus writers are conditional on the room not being ended or suspended. One `SaveStatusToast`, no extra error toasts.
- **RULE 6. The Moderator owns `current_speaker`** and ignores its realtime events. Commenters process them.
- **RULE 6b. Clocks run on the database clock.** `serverNow()` / `serverNowIso()`, never `Date.now()`, against a session timestamp. Persist an anchor once; nothing is ever written per second. Pause, restart, and phase + caucus are each ONE write. Speeches are logged only by `floorSpeech.ts`, once per turn key.
- **Offline.** Safe writes park and retry when the connection returns; Suspend, End, reopen and the live pause never park. `OFFLINE_RESILIENCE` is the kill switch.
- List order comes from the `speakers_list_add` and `speakers_list_reorder` RPCs, never from a position worked out in the browser.

## Must never happen
1. Wipe `speakersList` when entering a caucus.
2. Put GSL delegates in `caucusQueue`, or the reverse.
3. Call `setCommittee` or `updateLocal` inside the timer interval.
4. Set `localUpdateTime` from a tick.
5. Call `clearCurrentSpeaker` when entering a caucus (it races the next speaker).
6. Use `committee.chairNames[0]` as the chat sender: use `myChairName` from the URL.
7. Remove an absent delegate from the GSL during a roll call (pre-session).
8. Pass the current speaker to the caucus `RollCallPanel`.
9. Await a database write before updating the screen.
10. Delete or act on a motion that still has a temporary id.
11. Use a native date input.
12. Write the whole settings blob: patch only the changed keys. Keys in `NON_HYDRATED_SETTING_KEYS` each have their own writer.
13. Regenerate `chairJoinSuffix` when the database has one: it is the only write credential and would lock every chair out.
14. Call `getSettings(code)` on the delegate or advisor pages: it silently returns defaults. Read from the committee row (`getCommitteeFlags`, `getScoringConfig`, `docName`, `floorName`).
15. Treat `isViewOnly` as a permission. It only hides buttons; anyone with the chair password can write.
16. Show awards in a standalone session, or an unpublished nomination to a delegate.
17. Let a phone into a seat without the chair's Approve while approval is on.

## Facts that are easy to get wrong
- One **Moderator** holds the gavel, on one device; every other chair is a **Commenter**. Ask `gavelRoleOf(committee)`, never compare names. Stored names did not change (`headChair`, `isViewOnly`).
- `resuming_chair` is a one-shot latch: never loosen its `is null` guard. It is unrelated to the gavel.
- An end can be undone for 24 hours, or until a conference's last day. Conference rooms are never auto-deleted. The database and `roomRetention.ts` share the numbers.
- Attendance changes only through Roll Call; an absent delegation is never added to a list.
- Observers count for quorum and motions, not for the final vote on a resolution.
- `messages` also holds the scoring ledger. Never mutate `committee.messages` in place.
- `is_session_chair` and `has_session_code` read request headers, so writes go through `sessionClient(code, suffix)`.
- Seat claims stop honest collisions. They are not security.
- Every string is translated: see `i18n.md`.

## Which doc
Rules 1 to 6b in full: `critical-architectural-rules-never-violate-these.md`. Then: `gsl`, `moderated-caucus`, `unmoderated-caucus-consultation-tour-de-table`, `motions-modal`, `suspend-debate`, `end-debate`, `roll-call`, `rollcallpanel`, `chat`, `documents`, `settings` (also scoring), `chair-roles-the-gavel` (also the comment dock), `setting-the-agenda`, `awards`, `delegate-view`, `join-page`, `faculty-advisor-view`, `voting-page`, `chair-top-bar-and-sidebar-masthead`, `floor-emblem`, `conference-promo-pop-up`, `database-tables`. How a committee really runs: `EXPERIENCE.md`.
