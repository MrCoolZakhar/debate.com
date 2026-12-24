'use client';

// The creation wizard's quiet motion (Peter, 17 Dec 2026): the step content
// slides and fades in from the direction of travel, a picked choice card gets
// one short press, the progress marker glides to its step, and a revealed
// panel rises from under the cards. Every movement is 150 to 300 ms, eases out
// and uses transform and opacity only. All of it is switched off by
// prefers-reduced-motion.
//
// WizardShell (src/components/wizard.tsx, shared with the apply flow) draws
// its own progress dots, and a new shell is mounted for every step, so those
// dots can never animate. They are hidden here and WizardProgress, mounted
// once above the steps, draws the one that moves.

import type { CSSProperties } from 'react';

const OUT = 'cubic-bezier(.2,.8,.2,1)';

export const WIZARD_MOTION_CSS = `
.gv-wz-root{overflow-x:clip}

/* The shell's own dots (aria-label "Step n of N") give way to WizardProgress. */
.gv-wz-step [aria-label^="Step "]{display:none}

/* The step slides in from the direction of travel. */
.gv-wz-step{animation:gv-wz-in-fwd 260ms ${OUT} backwards}
.gv-wz-step[data-dir="back"]{animation-name:gv-wz-in-back}
@keyframes gv-wz-in-fwd{from{opacity:0;transform:translateX(26px)}to{opacity:1;transform:none}}
@keyframes gv-wz-in-back{from{opacity:0;transform:translateX(-26px)}to{opacity:1;transform:none}}

/* A picked choice card: one short press. scale, because the look below pins transform. */
.gv-wz-step .gv-cardsel [aria-checked="true"],
.gv-wz-step .gv-twotab [aria-checked="true"]{animation:gv-wz-pick 240ms ${OUT}}
@keyframes gv-wz-pick{0%{scale:.96}}

/* A panel that appears under the cards (the delegate fee). */
.gv-wz-rise{animation:gv-wz-rise 250ms ${OUT} backwards}
@keyframes gv-wz-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}

/* A small popover above its icon. */
.gv-wz-pop{animation:gv-wz-pop 170ms ${OUT} backwards}
@keyframes gv-wz-pop{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}

/* The progress marker glides from step to step. */
.gv-wz-progress{position:relative;width:100%;max-width:300px;margin:8px auto 26px}
.gv-wz-track{display:flex;gap:6px}
.gv-wz-seg{position:relative;flex:1;height:6px;border-radius:999px;background:color-mix(in srgb,#1B3828 14%,transparent);overflow:hidden}
.gv-wz-seg-done{position:absolute;inset:0;background:#1B3828;border-radius:999px;opacity:0;transition:opacity 260ms ease-out}
.gv-wz-seg-done[data-on="1"]{opacity:1}
.gv-wz-thumb{position:absolute;left:0;top:0;height:6px;border-radius:999px;
  width:calc((100% - (var(--n) - 1) * 6px) / var(--n));
  transform:translateX(calc(var(--i) * (100% + 6px)));
  background:#B6871F;
  transition:transform 300ms ${OUT}}

/* The intent cards' pictures, larger (the card's own rules still fit it to the screen). */
@media (min-width:720px){.gv-wz-intent .gv-int-ico{width:clamp(50px,9.6vh,92px);height:clamp(50px,9.6vh,92px)}}
@media (max-width:719px){.gv-wz-intent .gv-int-ico{width:44px;height:44px}}

@media (prefers-reduced-motion:reduce){
  .gv-wz-step,.gv-wz-rise,.gv-wz-pop,
  .gv-wz-step .gv-cardsel [aria-checked="true"],
  .gv-wz-step .gv-twotab [aria-checked="true"]{animation:none}
  .gv-wz-thumb,.gv-wz-seg-done{transition:none}
}
`;

// The new look (Peter, 23 Dec 2026): white cards 20 round, the picture, the label, and a forest
// outline on the chosen one. WizardShell, TwoTabPick and CardSelect are shared with the apply
// flow and the ambassador form, which keep theirs, so it lives here, scoped to this wizard; the
// shared cards style themselves inline, hence the !important.
const WIZARD_LOOK_CSS = `
.gv-wz-step h1{font-weight:800!important;font-size:clamp(28px,5.4vw,42px)!important;letter-spacing:-.025em!important;text-wrap:balance}
.gv-wz-step button[aria-label="Go back"]{background:#FFFFFF!important;color:#1C1410!important;transform:none!important;box-shadow:0 1px 2px rgba(60,44,20,.16)!important}
.gv-wz-step button[aria-label="Go back"]:hover{background:#FAF8F3!important}
.gv-wz-step button[aria-label="Go back"]:focus-visible{outline:2px solid #B6871F;outline-offset:2px}

.gv-wz-step .gv-twotab>button,
.gv-wz-step .gv-cardsel>button{background:#FFFFFF!important;border:3px solid transparent!important;border-radius:20px!important;transform:none!important;
  -webkit-backdrop-filter:none!important;backdrop-filter:none!important;
  box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)!important;transition:box-shadow 180ms ease,border-color 180ms ease,scale 120ms ease!important}
.gv-wz-step .gv-twotab>button:active,.gv-wz-step .gv-cardsel>button:active{scale:.98}
.gv-wz-step .gv-twotab>button[aria-checked="true"],
.gv-wz-step .gv-cardsel>button[aria-checked="true"]{border-color:#1B3828!important}
.gv-wz-step .gv-twotab>button:focus-visible,
.gv-wz-step .gv-cardsel>button:focus-visible{outline:2px solid #B6871F!important;outline-offset:3px}
@media (hover:hover){.gv-wz-step .gv-twotab>button:hover,.gv-wz-step .gv-cardsel>button:hover{box-shadow:0 2px 4px rgba(60,44,20,.12),0 18px 34px -14px rgba(60,44,20,.4)!important}}
/* The outline says it: no second mark in the corner. */
.gv-wz-step .gv-twotab>button>span.absolute,.gv-wz-step .gv-cardsel>button>span.absolute{display:none}

.gv-wz-step .gv-twotab{gap:16px}
.gv-wz-step .gv-twotab>button{min-height:0!important;padding:0 0 26px!important}
.gv-wz-step .gv-twotab>button>span:last-child{font-size:20px!important;color:#1C1410!important}
.gv-wz-step .gv-twotab .gv-twotab-art{height:200px!important;margin-bottom:22px!important;border-radius:16px;filter:none!important;opacity:1!important}
/* A phone: picture beside the label, so the three answers and the button fit one screen. */
@media (max-width:559px){
  .gv-wz-step .gv-twotab{gap:12px}
  .gv-wz-step .gv-twotab>button{flex-direction:row!important;align-items:center!important;padding:0!important}
  .gv-wz-step .gv-twotab .gv-twotab-art{width:132px!important;height:92px!important;flex:none;margin:0!important}
  .gv-wz-step .gv-twotab>button>span:last-child{font-size:18px!important;padding:0 18px!important;text-align:start}
}
.gv-wz-step input[placeholder="Search…"]{background:#FFFFFF!important;font-size:16px!important;border-radius:12px!important;box-shadow:inset 0 0 0 1.5px rgba(28,20,16,.16)!important}
`;

/** The white card every group of fields sits on. */
export const WIZARD_CARD: CSSProperties = {
  backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20,
  boxShadow: '0 1px 2px rgba(60,44,20,.10), 0 8px 22px -10px rgba(60,44,20,.22)',
};

export function WizardMotionStyles() {
  return <style>{WIZARD_MOTION_CSS + WIZARD_LOOK_CSS}</style>;
}

/** The wizard's one progress rail: a gold marker that glides along the steps. */
export function WizardProgress({ step, total }: { step: number; total: number }) {
  const vars = { ['--i' as string]: step - 1, ['--n' as string]: total } as CSSProperties;
  return (
    <div
      className="gv-wz-progress"
      role="progressbar"
      aria-label={`Step ${step} of ${total}`}
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={step}
      style={vars}
    >
      <div className="gv-wz-track" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className="gv-wz-seg">
            <span className="gv-wz-seg-done" data-on={i < step - 1 ? '1' : '0'} />
          </span>
        ))}
      </div>
      <span className="gv-wz-thumb" aria-hidden />
    </div>
  );
}

/** Soft fade of a live preview after its content changed. Web Animations,
 *  opacity only, skipped under prefers-reduced-motion. */
export function fadePreview(root: HTMLElement | null): void {
  if (!root || typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll<HTMLElement>('section[aria-label="Preview of your conference"], .gv-rv-frame').forEach((el) => {
    el.animate([{ opacity: 0.78 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
  });
}
