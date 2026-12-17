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
import { NEU } from '@/components/neu';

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

/* A picked choice card: one short press, the cards' own check pops in with it.
   Only the start is given, so it settles on whatever the card's own state is. */
.gv-wz-step .gv-cardsel [aria-checked="true"],
.gv-wz-step .gv-twotab [aria-checked="true"]{animation:gv-wz-pick 240ms ${OUT}}
@keyframes gv-wz-pick{0%{transform:scale(.96)}}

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
  background:linear-gradient(90deg,${NEU.gold},${NEU.deepGold});
  box-shadow:0 2px 6px color-mix(in srgb,${NEU.deepGold} 33%,transparent);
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

export function WizardMotionStyles() {
  return <style>{WIZARD_MOTION_CSS}</style>;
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
