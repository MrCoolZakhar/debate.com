<!-- Full current rules for this area (moved from AGENTS.md on 22 Dec 2026). Short version: .claude/rules/live-sessions.md. Older history: docs/history/. -->

## FEATURE: SETTING THE AGENDA (conference sessions with 2-3 topics)

- `conference_committees.topics text[]` (CHECK 1..3). The session is minted with `topics[0]`; the dais chooses which opens debate and can switch later.
- Everything is in `src/components/AgendaPicker.tsx`: `useSessionAgendaTopics` (one anon read of `conference_committees.topics` by `session_id`), `useAgendaPicker`, the full-screen `AgendaPicker`.
- **Shown automatically** only when ALL hold: `sessionOrigin === 'conference'`, the query RETURNED 2+ topics, `phase === 'pre-session'`, not suspended or ended, `!isViewOnly`, `settings.agendaTopicIndex` absent. It overlays roll call and never delays it. Commenters are never blocked.
- Switching later: the picker opens from the Switch topic button under the topic (`agenda.canSwitch`: 2+ topics, Moderator, not ended). Clicking the topic text edits it inline instead.
- **Contract**: `committees.settings.agendaTopicIndex` is the 0-based index (absent = never chosen). `updateCommitteeAgendaInDB` writes it AND `committees.topic` in ONE statement through `set_committee_agenda` via `sessionClient(code, suffix)`, returning false when refused. `CommitteeEditorModal`'s re-sync reads the key. Optimistic first (non-structural), rolled back with `agenda_failed` on failure; a `localPick` guard stops a stale snapshot reopening the picker. Both loaders strip `agendaTopicIndex` on hydrate.
