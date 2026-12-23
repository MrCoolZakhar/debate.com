<!-- Full current rules for this area (moved from AGENTS.md on 22 Dec 2026). Short version: .claude/rules/live-sessions.md. Older history: docs/history/. -->

## DATABASE TABLES (DO NOT MODIFY SCHEMA WITHOUT EXPLICIT INSTRUCTION)

| Table | Purpose |
|-------|---------|
| `committees` | One row per session: phase, caucus (JSONB), settings (JSONB), topic, suspended_at, ended_at, expires_at, resuming_chair, chair_names, session_origin |
| `delegates` | One row per seat. Status absent / present / present-voting, `is_observer` |
| `speakers_list` | GSL queue (`list_type='gsl'`) AND caucus queue (`list_type='caucus'`). NEVER mix these |
| `current_speaker` | One row per committee: who speaks now, `time_remaining`, `started_at`, `time_granted`, `seated_at` |
| `motions` | Pending motions, plus the `join-request` and `gsl-request` pseudo-types; `status` pending / approved / denied |
| `documents` | Working papers and draft resolutions, `approval`, `intro_state`, `vote_state` (JSONB) |
| `messages` | Chat, plus the scoring ledger (sender `__system__`, recipient `__log__`) and system rows (sender `__system__`: group definitions and edits, recipient `__group__`) |
| `feedback` | Chair notes and factor ratings (`level` speech or document) |
| `session_broadcasts` | Organiser broadcasts and press releases shown in Everyone and as chair cards |
| `delegate_seat_claims` | One holder per seat (RLS on, no policies, RPC only) |
| `delegate_seat_kicks` | 10-minute tombstones written by `kick_delegate_seat` |
| `chair_device_claims` | One device per signed-in chair account per committee |
| `delegate_status_log` | Roll-call history, written by a trigger on `delegates` |
| `document_device_votes`, `document_device_ballots` | Device ballots: choices hidden until the reveal |
| `committee_analytics` | Archive written by the BEFORE DELETE trigger when a room is deleted |
