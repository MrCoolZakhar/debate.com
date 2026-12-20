'use client';
// The /crisis hero's backdrop (owner, 15 Dec 2026): a 1962 war room, looping (public/crisis/hero-warroom.mp4, played forwards
// then backwards so the loop has no seam), blurred and tinted red under the hero's glow. It drifts a few pixels against the
// pointer for depth. Reduced motion, or a phone on data saver, gets the still (hero-warroom.jpg) and no drift. Decorative.

import { useEffect, useRef } from 'react';
import styles from './landing.module.css';

const POSTER = '/crisis/hero-warroom.jpg?v=1';
const VIDEO = '/crisis/hero-warroom.mp4?v=1';

export default function HeroVideo() {
  const wrap = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    if (reduce || saver) { video.current?.pause(); return; }
    void video.current?.play().catch(() => {});
    const el = wrap.current;
    if (!el || !window.matchMedia('(pointer: fine)').matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const x = (e.clientX / window.innerWidth - 0.5) * -18;
        const y = (e.clientY / window.innerHeight - 0.5) * -12;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(1.06)`;
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => { window.removeEventListener('pointermove', onMove); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className={styles.heroVideo} aria-hidden="true">
      <div ref={wrap} className={styles.heroVideoMove}>
        <video ref={video} src={VIDEO} poster={POSTER} muted loop playsInline preload="metadata" />
      </div>
    </div>
  );
}
