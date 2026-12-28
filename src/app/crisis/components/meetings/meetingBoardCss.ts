// Gavelling Crisis: the layout of the Meetings board (Peter approved the drawing on 28 Dec 2026).
// Narrow or low windows: everything stacks (two columns from 768px) and the page scrolls, with fixed sizes.
// From 1180px wide and 620px high the board fills the window: each column scrolls inside itself, and the biggest card sizes its
// portraits and words from its own height (container units), so one request fills the page and four still fit.

export const MB_CSS = `
.mb { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); padding-top: 8px; }
.mb-col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.mb-hero { --f: 128px; --nf: 20px; --qf: 15.5px; --bh: 48px; --band: 148px; --ff: 15px; display: flex; flex-direction: column; overflow: hidden; }
.mb-hero-band { background: linear-gradient(165deg, #9A2A2A 0%, #6A1919 52%, #3A0E0F 100%); height: var(--band); flex: none; padding: 16px 22px; box-sizing: border-box; }
.mb-hero-faces { display: flex; justify-content: center; flex: none; margin-top: calc(var(--f) * -0.55); }
.mb-hero-body { display: flex; flex-direction: column; justify-content: space-between; gap: 16px; padding: 14px 22px 0; min-height: 0; flex: 1; }
.mb-hero-foot { flex: none; padding: 16px 22px 20px; }
.mb-facts { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px 26px; }
.mb-fact-short { display: none; }
.mb-row { display: flex; align-items: center; gap: 14px; padding: 14px 16px; }
.mb-row-act { display: flex; flex-direction: column; gap: 7px; flex: none; min-width: 106px; }
.mb-clock { font-size: clamp(54px, calc(22cqw - 30px), 108px); }
.mb-run { container-type: inline-size; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; padding: 18px; }
.mb-run-plain { gap: 10px; padding: 14px 16px 12px; }
.mb-run-plain .mb-clock { font-size: 46px; }
.mb-hist { padding: 16px 18px 8px; display: flex; flex-direction: column; min-height: 0; }
.mb-hist-list { margin: 8px 0 0; padding: 0; min-height: 0; }
.mb-hist-one { --hf: 116px; --ha: 17px; display: flex; flex-direction: column; gap: 18px; justify-content: space-between; padding: 14px 0 10px; }
@media (max-width: 559px) {
  .mb-row { flex-wrap: wrap; align-items: flex-start; }
  .mb-row-act { flex-direction: row; flex-basis: 100%; align-items: center; }
  .mb-row-act > button { flex: 1; justify-content: center; }
}
@media (min-width: 768px) {
  .mb { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
  .mb-3 > .mb-col:last-child { grid-column: 1 / -1; }
}
@media (min-width: 1180px) and (min-height: 620px) {
  .mb { height: calc(100dvh - 86px); align-items: stretch; grid-template-rows: minmax(0, 1fr); padding-top: 4px; }
  .mb-2 { grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr); }
  .mb-3 { grid-template-columns: minmax(0, 1.26fr) minmax(0, 1.04fr) minmax(0, 0.94fr); }
  .mb-3 > .mb-col:last-child { grid-column: auto; }
  /* A column scrolls inside itself; the padding keeps the cards' shadows whole. */
  .mb-col, .mb-hist-list, .mb-hero-body { scrollbar-width: thin; scrollbar-color: rgba(110,30,30,0.22) transparent; }
  .mb-col { overflow-y: auto; min-height: 0; margin: -4px -7px -14px; padding: 4px 7px 14px; gap: 12px; }
  .mb-col > * { flex: none; }
  .mb-hero { container-type: size; flex: 1 0 366px !important;
    --f: min(33cqh, var(--fw)); --band: 32cqh; --nf: clamp(19px, calc(3.43cqh + 7.6px), 40px); --qf: clamp(14px, calc(2.54cqh + 5.2px), 29px);
    --bh: clamp(44px, calc(4.57cqh + 28px), 62px); --ff: clamp(13px, calc(1.3cqh + 9px), 22px); }
  .mb-hero-body { overflow-y: auto; justify-content: space-evenly; gap: 8px; padding-top: 10px; }
  .mb-hero-foot { padding: 12px 22px 18px; }
  .mb-row { padding: 8px 14px; gap: 13px; }
  .mb-row-act { gap: 5px; }
  .mb-row-act > button { height: 31px; padding-top: 0; padding-bottom: 0; }
  .mb-hero-in[data-tall] .mb-facts { align-self: stretch; }
  .mb-hero-in[data-tall] .mb-facts { background: #FBEDE7; border-radius: 18px; padding: 18px; }
  .mb-run-first { flex: 1 0 auto !important; max-height: 560px; }
  .mb-hist { flex: 0 1 auto !important; }
  .mb-hist-list { overflow-y: auto; }
  .mb-hist-tall { flex: 1 0 auto !important; }
  .mb-hist-one { --hf: 156px; --ha: 20px; flex: 1; }
}
/* Three columns are too narrow on a small laptop: the history goes under the approved meetings, both scrolling inside themselves. */
@media (min-width: 1180px) and (max-width: 1359px) and (min-height: 620px) {
  .mb-3 { grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1.55fr) minmax(0, 1fr); row-gap: 24px; }
  .mb-3 > .mb-one { grid-row: 1 / -1; }
  .mb-3 > .mb-col:last-child { grid-column: 2; }
}
/* With little height the facts are one line of icons and values. */
@container (max-height: 470px) {
  .mb-fact-label { display: none !important; }
  .mb-fact-short { display: inline; }
  .mb-facts { gap: 4px 16px; }
  .mb-facts svg { width: 16px; height: 16px; }
  .mb-facts > span { gap: 6px !important; }
}
@media (min-width: 1180px) and (min-height: 620px) and (max-height: 779px) { .mb-hist-one { --hf: 96px; --ha: 17px; } }
@media (min-width: 1600px) and (min-height: 900px) { .mb-hist-one { --hf: 210px; --ha: 23px; } }
`;
