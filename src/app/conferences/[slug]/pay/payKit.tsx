'use client';

// payKit.tsx — the /pay page's look (prompt 95), in the Store and purchase
// pop-up language: white cards on ivory, big numbers with a caption, one
// forest button, quiet outline buttons, states as an icon and plain words.

import { OUTFIT } from '@/components/neu';

export const INK = '#1C1410';
export const INK_SOFT = '#5A5046';
export const FOREST = 'var(--gv-main)';
export const GOLD = 'var(--gv-accent-light)';
export const DEEP_GOLD = 'var(--gv-accent)';
export const IVORY = '#FAF8F3';
export const LINE = 'color-mix(in srgb, var(--gv-main) 12%, transparent)';
export const DANGER = '#8B2020';
export const GREEN = 'var(--gv-main-mid)';

export const PAY_CSS = `
.gv-pay{font-family:${OUTFIT};color:${INK}}
.gv-pay-card{position:relative;background:#FFFFFF;border-radius:20px;padding:20px 20px 18px;box-shadow:0 1px 0 color-mix(in srgb, var(--gv-main) 8%, transparent),0 18px 40px -32px color-mix(in srgb, var(--gv-main) 35%, transparent)}
.gv-pay-sect{margin:0 0 10px;font-size:19px;font-weight:800;line-height:1.25;color:${INK}}
.gv-pay-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 20px;border-radius:13px;border:none;cursor:pointer;font-family:${OUTFIT};font-size:14.5px;font-weight:700;text-decoration:none;transition:background-color 140ms ease,transform 120ms ease,opacity 140ms ease}
.gv-pay-btn:active{transform:scale(0.985)}
.gv-pay-btn:disabled{opacity:0.55;cursor:default;transform:none}
.gv-pay-btn:focus{outline:none}
.gv-pay-btn:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-pay-forest{background:var(--gv-main);box-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 1px 2px rgba(16,34,24,0.4);color:var(--gv-on-main)}
.gv-pay-forest:hover:not(:disabled){filter:brightness(1.1)}
.gv-pay-outline{background:#FFFFFF;color:${INK};box-shadow:inset 0 0 0 1px rgba(28,20,16,0.18),0 1px 1px rgba(28,20,16,0.06)}
.gv-pay-outline:hover:not(:disabled){background:${IVORY}}
.gv-pay-link{background:none;border:none;padding:0;font-family:${OUTFIT};font-size:13.5px;font-weight:700;color:${FOREST};text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.gv-pay-link:focus{outline:none}
.gv-pay-link:focus-visible{outline:2px solid ${FOREST};outline-offset:2px;border-radius:4px}
/* 44px hit areas for the links beside Pay, in the list header and back to the conference */
.gv-pay-bar .gv-pay-link,.gv-pay-listhead .gv-pay-link,.gv-pay-link.gv-pay-back{display:inline-flex;align-items:center;min-height:44px;padding:0 6px}
.gv-pay-link.gv-pay-back{margin-left:-6px}
.gv-pay-quiet{margin:0;font-size:13.5px;line-height:1.5;color:${INK_SOFT}}
.gv-pay-err{margin:0;font-size:13.5px;line-height:1.5;color:${DANGER}}

/* Balance */
.gv-pay-bal{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:18px 36px;align-items:start}
.gv-pay-bal > div{min-width:0;container-type:inline-size}
.gv-pay-bal .gv-pay-big{white-space:nowrap;font-size:min(34px,14cqi)}
@media (max-width:639px){.gv-pay-bal{grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 16px}}
.gv-pay-big{display:block;font-size:34px;font-weight:900;letter-spacing:-0.03em;line-height:1.05;font-variant-numeric:tabular-nums}
.gv-pay-big-cap{display:block;margin-top:4px;font-size:13px;font-weight:600;color:${INK_SOFT}}
.gv-pay-break{margin:10px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:3px}
.gv-pay-break li{display:flex;justify-content:space-between;gap:14px;font-size:13.5px;color:${INK_SOFT};font-variant-numeric:tabular-nums}

/* Items */
.gv-pay-items{display:flex;flex-direction:column;background:#FFFFFF;border-radius:20px;padding:4px 0;box-shadow:0 1px 0 color-mix(in srgb, var(--gv-main) 8%, transparent),0 18px 40px -32px color-mix(in srgb, var(--gv-main) 35%, transparent)}
.gv-pay-item{display:grid;grid-template-columns:44px minmax(0,1fr) auto 44px;gap:6px 8px;align-items:start;padding:12px 10px 12px 6px}
.gv-pay-item + .gv-pay-item{border-top:1px solid ${LINE}}
.gv-pay-item[data-selected]{background:color-mix(in srgb, var(--gv-accent-light) 16%, transparent)}
.gv-pay-tick{width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center}
.gv-pay-tick input{width:20px;height:20px;accent-color:${FOREST};cursor:pointer}
.gv-pay-name{margin:11px 0 0;font-size:15.5px;font-weight:700;line-height:1.3;overflow-wrap:anywhere}
.gv-pay-for{margin:2px 0 0;font-size:13px;color:${INK_SOFT};overflow-wrap:anywhere}
.gv-pay-state{margin:6px 0 0;display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:600}
.gv-pay-sub{margin:3px 0 0;font-size:13px;line-height:1.45;color:${INK_SOFT};overflow-wrap:anywhere}
.gv-pay-amt{margin:11px 4px 0 0;font-size:16px;font-weight:800;font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}
.gv-pay-x{width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border:none;background:none;border-radius:12px;color:${INK_SOFT};cursor:pointer}
.gv-pay-x:hover{background:${IVORY};color:${DANGER}}
.gv-pay-x:focus{outline:none}
.gv-pay-x:focus-visible{outline:2px solid ${FOREST};outline-offset:-2px}
.gv-pay-confirm{grid-column:2 / -1;margin:6px 8px 4px 0;padding:12px 14px;border-radius:12px;background:${IVORY};display:flex;flex-direction:column;gap:10px}

/* Bottom pay bar */
.gv-pay-bar{position:sticky;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:30;margin-top:14px;display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;padding:12px 14px 12px 18px;border-radius:18px;background:#FFFFFF;box-shadow:0 2px 0 color-mix(in srgb, var(--gv-main) 6%, transparent),0 18px 40px -16px color-mix(in srgb, var(--gv-main) 50%, transparent)}
.gv-pay-bar-sum{margin-right:auto;font-size:16px;font-weight:800;font-variant-numeric:tabular-nums}
/* Discount codes (prompt 107): the link under Pay (under the total on phones) and the applied chip */
.gv-pay-bar-pay{display:inline-flex;flex-direction:column;align-items:center;gap:0}
.gv-pay-bar .gv-pay-link.gv-pay-code-link{min-height:32px;font-size:13px;font-weight:700}
.gv-pay-code-phone{display:none!important}
.gv-pay-code-chip{display:inline-flex;align-items:center;gap:4px;margin-left:8px;padding:2px 4px 2px 10px;border-radius:999px;background:color-mix(in srgb, var(--gv-accent-light) 45%, transparent);color:${FOREST};font-size:12.5px;font-weight:800;letter-spacing:0.04em;vertical-align:2px}
.gv-pay-code-chip button{width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border:none;border-radius:999px;background:transparent;color:${FOREST};cursor:pointer}
.gv-pay-code-chip button:hover{background:color-mix(in srgb, var(--gv-main) 10%, transparent)}
.gv-pay-code-chip button:focus{outline:none}
.gv-pay-code-chip button:focus-visible{outline:2px solid ${FOREST}}
@media (max-width:639px){.gv-pay-code-desk{display:none!important}.gv-pay-code-phone{display:inline-flex!important;margin-left:-6px}}
@media (max-width:1023px){.gv-pay-bar{bottom:calc(74px + env(safe-area-inset-bottom,0px))}}
.gv-pay-bar span.gv-pay-bar-aux{display:contents}
/* Item list header: the bar's Select all, Clear and Upload proof, phones only */
.gv-pay-listhead{display:none}
@media (max-width:639px){
  .gv-pay-bar .gv-pay-bar-aux,.gv-pay-bar span.gv-pay-bar-aux{display:none}
  .gv-pay-bar{flex-wrap:nowrap;gap:12px;padding:10px 10px 10px 16px}
  .gv-pay-bar-sum{min-width:0;font-size:15px}
  .gv-pay-bar .gv-pay-btn{flex-shrink:0}
  .gv-pay-bar-btn-total{display:none}
  .gv-pay-listhead{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin:0 0 -8px}
}

/* Receipts */
.gv-pay-receipts{display:flex;flex-direction:column;gap:8px}
.gv-pay-receipt{display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;border:none;border-radius:16px;background:#FFFFFF;cursor:pointer;text-align:left;font-family:${OUTFIT};color:${INK};box-shadow:0 1px 0 color-mix(in srgb, var(--gv-main) 8%, transparent),0 14px 30px -28px color-mix(in srgb, var(--gv-main) 50%, transparent)}
.gv-pay-receipt:hover{background:${IVORY}}
.gv-pay-receipt:focus{outline:none}
.gv-pay-receipt:focus-visible{box-shadow:0 0 0 2px ${FOREST}}

/* Right column */
.gv-pay-action{display:flex;align-items:center;gap:14px;width:100%;padding:14px 16px;border:none;border-radius:16px;background:#FFFFFF;cursor:pointer;text-align:left;font-family:${OUTFIT};color:${INK};box-shadow:0 1px 0 color-mix(in srgb, var(--gv-main) 8%, transparent),0 14px 30px -28px color-mix(in srgb, var(--gv-main) 50%, transparent);transition:transform 160ms ease}
.gv-pay-action:hover{transform:translateY(-1px)}
.gv-pay-action:focus{outline:none}
.gv-pay-action:focus-visible{box-shadow:0 0 0 2px ${FOREST}}
.gv-pay-action-icon{width:40px;height:40px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;background:color-mix(in srgb, var(--gv-accent-light) 45%, transparent);color:${FOREST};flex-shrink:0}
.gv-pay-action b{display:block;font-size:14.5px;font-weight:800}
.gv-pay-action small{display:block;margin-top:2px;font-size:12.5px;color:${INK_SOFT}}

/* Layout (prompt 101): a sticky rail with the two tabs, the middle, the right column */
.gv-pay-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:18px 24px;align-items:start}
.gv-pay-rail{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.gv-pay-tab{display:flex;align-items:center;justify-content:center;gap:10px;min-height:46px;padding:0 16px;border:none;border-radius:14px;background:#FFFFFF;font-family:${OUTFIT};font-size:15px;font-weight:700;color:${INK_SOFT};cursor:pointer;box-shadow:0 1px 0 color-mix(in srgb, var(--gv-main) 8%, transparent),0 10px 24px -22px color-mix(in srgb, var(--gv-main) 50%, transparent);text-align:left}
.gv-pay-tab:hover{color:${INK}}
.gv-pay-tab[aria-current="page"]{background:${FOREST};color:${GOLD}}
.gv-pay-tab:focus{outline:none}
.gv-pay-tab:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-pay-tab-n{font-size:15px;font-weight:800;font-variant-numeric:tabular-nums}
/* One column (below 1024px): the middle column dissolves into the grid. Phone order (prompt 82):
   the balance, the tab's items (Ongoing Payments with them) or paid list, the action cards,
   then documents (.gv-pay-after); only one ActionsColumn is mounted. */
@media (max-width:1023px){
  .gv-pay-mid{display:contents}
  .gv-pay-mid > *{order:3;min-width:0}
  .gv-pay-mid > .gv-pay-head{order:1}
  .gv-pay-side{order:4}
  .gv-pay-mid > .gv-pay-after{order:5}
  .gv-pay-side:empty{display:none}
}
@media (min-width:1024px){
  .gv-pay-layout{grid-template-columns:180px minmax(0,1fr) 300px}
  .gv-pay-rail{position:sticky;top:96px;grid-template-columns:minmax(0,1fr);gap:6px}
  .gv-pay-tab{justify-content:space-between}
}

/* Pop-ups on PurchaseShell */
/* Small pop-ups (lock, QR, bank details, cancel): as tall as their content, never the
   purchase pop-up's 560px minimum; a bottom sheet on phones instead of a full screen. */
.gv-buy-panel.gv-pay-small{max-width:440px;min-height:0}
.gv-buy-panel.gv-pay-small .gv-buy-body{flex-direction:column}
@media (max-width:743px){.gv-buy-panel.gv-pay-small{height:auto;max-height:92dvh;margin-top:auto;border-radius:28px 28px 0 0}}
.gv-buy-panel.gv-pay-pop{max-width:640px}
.gv-buy-panel.gv-pay-mid{max-width:560px}
/* Every /pay pop-up is as tall as its content (prompt 106): no 560px minimum, a
   bottom sheet on phones. A pop-up panel with gv-pay-mid must stay a box: the
   one-column page rule above (.gv-pay-mid{display:contents}) is for the middle
   column, not for a panel that shares the class name. */
.gv-buy-panel.gv-pay-pop,.gv-buy-panel.gv-pay-mid,.gv-buy-panel.gv-pay-manual,.gv-buy-panel.gv-pd-view{min-height:0}
.gv-buy-panel.gv-pay-pop .gv-buy-body,.gv-buy-panel.gv-pay-mid .gv-buy-body,.gv-buy-panel.gv-pay-manual .gv-buy-body,.gv-buy-panel.gv-pd-view .gv-buy-body{flex-direction:column}
@media (max-width:1023px){.gv-buy-panel.gv-pay-mid{display:flex}}
@media (max-width:743px){.gv-buy-panel.gv-pay-pop,.gv-buy-panel.gv-pay-mid,.gv-buy-panel.gv-pay-manual,.gv-buy-panel.gv-pd-view{height:auto;max-height:92dvh;margin-top:auto;border-radius:28px 28px 0 0}}
.gv-pay-rows{display:flex;flex-direction:column;border-radius:14px;background:#FFFFFF;padding:4px 14px}
.gv-pay-row{display:flex;justify-content:space-between;gap:16px;padding:10px 0;font-size:14.5px}
.gv-pay-row + .gv-pay-row{border-top:1px solid ${LINE}}
.gv-pay-row b{font-variant-numeric:tabular-nums}
`;
