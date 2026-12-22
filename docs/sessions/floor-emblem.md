<!-- Full current rules for this area (moved from AGENTS.md on 22 Dec 2026). Short version: .claude/rules/live-sessions.md. Older history: docs/history/. -->

## COMPONENT: Floor emblem

- `src/components/FloorEmblemBackdrop.tsx`, the first child of the chair page's floor `<main>` (which is `relative isolate` for it): the Gavelling mark drawn very large and faint as an emboss (`/gavelling-mark.png`'s alpha as a CSS mask, never a picture). Do not raise its strength without being asked.
- Centred on the element with class `floor-emblem-anchor` inside `<main>` (the floor flag, the Room Order disc, the unmoderated countdown); no anchor = the floor's centre. Keep that class on whatever you draw as the floor speaker.
- z-index -1 inside `<main>`, `pointer-events: none`, `aria-hidden`, static.
- **No React state and nothing per second**: position and size are written to the node, re-measured only on a ResizeObserver or a `childList` MutationObserver (a clock tick never triggers it), coalesced into one rAF with a timer behind it. Rects are divided by the FitToScreen scale.
- Side effect of `isolate`: floor content with its own z-index stacks inside `<main>`; portaled layers are unaffected.
