'use client';

// ── Organiser dashboard: the one-screen grid ────────────────────────────────
//
// Owner, 21 Sep 2026: "On my laptop screen currently, there is lots of empty
// space and the page is scrollable." The dashboard now FITS the window from
// 1024 px wide and 600 px tall (every laptop: 1280x800, 1440x900, 1536x864 and
// their real, chrome-reduced viewports): the grid takes exactly the height
// under the 56 px top bar and every card spends the height it is given. Only
// the insides of the priorities list, the activity feed and the chart table
// ever scroll. Below that size (tablets, phones, a tiny window) it is an
// ordinary scrolling stack. The rule is written down in
// docs/ui-audit/00-DESIGN-RULEBOOK.md (§9) and CLAUDE.md §8.
//
//   ┌──────────────┬──────────────────────┬──────────────┐
//   │ priorities   │ invites dial         │ traffic      │  row 1: natural height
//   │ (shrinks,    ├──────────────────────┴──────────────┤
//   │  scrolls)    │ participants over time (fills)       │  row 2: the rest
//   ├──────────────┤                                      │
//   │ activity     │                                      │
//   │ (fills)      │                                      │
//   └──────────────┴──────────────────────────────────────┘

/** Scoped CSS for the grid. Plain CSS because the fit mode is a width AND a
 *  height media query, which reads far better here than as Tailwind variants. */
export const DASH_CSS = `
.gv-dash { display: flex; flex-direction: column; min-height: calc(100vh - var(--gv-mtop)); padding: 14px 20px 20px; }
.gv-dash-grid { display: flex; flex-direction: column; gap: 14px; }
.gv-dash-col1 { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.gv-dash-cell { min-width: 0; }
.gv-dash-chart { height: 420px; }
.gv-dash-activity { display: flex; flex-direction: column; min-height: 300px; }
@media (min-width: 1024px) and (min-height: 600px) {
  .gv-dash { height: calc(100dvh - var(--gv-mtop)); min-height: 0; padding: 0 14px 14px 0; }
  .gv-dash-grid {
    flex: 1; min-height: 0; display: grid;
    grid-template-columns: clamp(300px, 32%, 420px) minmax(0, 1fr) minmax(240px, 27%);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .gv-dash-col1 { grid-column: 1; grid-row: 1 / 3; min-height: 0; }
  .gv-dash-prio { flex: 0 1 auto; min-height: 0; max-height: 62%; }
  .gv-dash-prio-rows { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: thin; margin: 0 -6px; padding: 2px 6px 4px; }
  .gv-dash-activity { flex: 1 1 0; min-height: 170px; display: flex; flex-direction: column; }
  .gv-dash-dial { grid-column: 2; grid-row: 1; }
  .gv-dash-traffic { grid-column: 3; grid-row: 1; }
  .gv-dash-chart { grid-column: 2 / 4; grid-row: 2; height: auto; min-height: 0; }
}
`;
