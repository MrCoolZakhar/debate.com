<!-- Full current rules for this area (moved from AGENTS.md on 22 Dec 2026). Short version: .claude/rules/live-sessions.md. Older history: docs/history/. -->

## COMPONENT: Conference promo pop-up

- `src/components/ConferencePromoDialog.tsx`, mounted by the chair page beside `{agenda.picker}`: one heading, one line, Explore conferences (opens `/` in a NEW tab) and Not now. Keys `promo_conf_*`.
- **Shown only when all hold**: Moderator device (`!isViewOnly`), `sessionOrigin !== 'conference'`, `phase === 'unmoderated-caucus'` and NOT `caucus.isConsultation`, not during the caucus loading screen, not suspended or ended, the caucus clock has run 3 minutes (database clock), nothing else open (`blocked`: Motions, Documents, Settings, Scoreboard, Chat, tutorial, presenter, any `[aria-modal]` / dialog in the DOM), the tab visible, never shown before for this code on this device (`localStorage gavelling-conference-promo:<CODE>`, stamped when it opens).
- Checked on a 15 s interval and on `visibilitychange`. No committee state, no writes. If eligibility drops while open it disappears for good. A `GrowDialog`, no em dashes in the copy.
