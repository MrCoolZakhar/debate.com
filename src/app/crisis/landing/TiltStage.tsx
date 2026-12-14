'use client';
// The hero dashboard's tilt: on hover the picture leans a few degrees toward the pointer (perspective rotateX / rotateY) and a soft
// light follows it. Written straight to the node through a ref and one rAF loop that eases toward the target and stops when it
// arrives; no React state per move. Resets on leave. Off for prefers-reduced-motion and for touch screens.

import { useEffect, useRef, type ReactNode } from 'react';
import styles from './landing.module.css';

const MAX_Y = 6; // degrees, left and right
const MAX_X = 4.5; // degrees, up and down

export default function TiltStage({ children }: { children: ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const dashRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const dash = dashRef.current;
    if (!stage || !dash) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');

    let target = { rx: 0, ry: 0 };
    let now = { rx: 0, ry: 0 };
    let raf = 0;

    const paint = () => {
      now = { rx: now.rx + (target.rx - now.rx) * 0.12, ry: now.ry + (target.ry - now.ry) * 0.12 };
      const done = Math.abs(target.rx - now.rx) < 0.01 && Math.abs(target.ry - now.ry) < 0.01;
      if (done) now = { ...target };
      dash.style.transform = now.rx === 0 && now.ry === 0 ? '' : `rotateX(${now.rx.toFixed(3)}deg) rotateY(${now.ry.toFixed(3)}deg)`;
      raf = done ? 0 : requestAnimationFrame(paint);
    };
    const run = () => { if (!raf) raf = requestAnimationFrame(paint); };

    const onMove = (e: PointerEvent) => {
      if (still.matches || !fine.matches || e.pointerType !== 'mouse') return;
      const r = dash.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      // The side under the pointer comes toward the viewer: a positive rotateY sends the right edge away, a negative
      // rotateX sends the top edge toward us.
      target = { rx: (py - 0.5) * 2 * MAX_X, ry: -(px - 0.5) * 2 * MAX_Y };
      dash.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
      dash.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
      dash.style.setProperty('--go', '1');
      run();
    };
    const onLeave = () => {
      target = { rx: 0, ry: 0 };
      dash.style.setProperty('--go', '0');
      run();
    };

    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerleave', onLeave);
    return () => {
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
      dash.style.transform = '';
    };
  }, []);

  return (
    <div ref={stageRef} className={styles.stage}>
      <div ref={dashRef} className={styles.dash}>
        {children}
        <span className={styles.glare} aria-hidden="true" />
      </div>
    </div>
  );
}
