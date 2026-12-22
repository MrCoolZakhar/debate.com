<!-- Full current rules for this area (moved from AGENTS.md on 22 Dec 2026). Short version: .claude/rules/live-sessions.md. Older history: docs/history/. -->

## UI RULES

### RULE: Always use the shared DatePicker for dates
- The native `<input type="date">` (and any other old or native date picker) must **NEVER** be used anywhere in the app. **EVERY** date input uses `@/components/DatePicker` (`value` ISO `'YYYY-MM-DD'`, `onChange(iso)`, optional `min` / `max` / `placeholder`).

### RULE: Popovers, dropdowns and tooltips must NEVER be clipped
- Any floating layer must **NEVER** be cut off by an ancestor's `overflow` or run off the viewport. Render it through `@/components/Portal` at **fixed** coordinates from the trigger's `getBoundingClientRect()`; reposition on `scroll` (capture) and `resize`; close on outside click accounting for the portaled node; **flip** near the right or bottom edge. Inside FitToScreen, convert into `#fit-root`'s scaled space (`voting/anchorPosition.ts`). Reference: the applications `PaymentMenu`, the shared `DatePicker`, `ConferenceRosterPicker`.
- **NEVER** un-clip a popover by loosening a shared card's `overflow`. Fix it at the popover.

### RULE: Informational "i" / hint popups open on HOVER, not click
- Reveal on hover (with a small close delay) and on focus; prefer a native `title` for one-line hints. Click-to-toggle is for menus and actions only.

### RULE: Long committee names show the ACRONYM, with the full name small beneath
- The acronym is the primary larger label, the full name a smaller second line; use `committeeDisplayName(fullName, acronym?)` in `src/lib/presetNames.ts`, preferring an explicit `abbreviation`. If the name is already short, show it once. Applies everywhere committees render. (Delegation and character names follow the same two-row rule through `SeatName`.)
