'use client';
// The /crisis hero's backdrop (owner, 15 Dec 2026): a 1962 war room, looping (public/crisis/hero-warroom.mp4, played forwards
// then backwards so the loop has no seam), under the hero's red. No blur and no
// drift: blurring a playing video made the page lag (23 Dec 2026). Decorative.
// Bandwidth (owner, 20 Dec 2026: "have the hero video not load for all visitors"): everyone first gets the still
// (hero-warroom.jpg, 40 KB). The 670 KB video is fetched only on a computer (fine pointer, at least 1024 px wide) on a fast
// connection, not on data saver, without reduced motion, with the tab in view, once the page has settled. Phones, tablets,
// slow connections and background tabs never download it.

import { useEffect, useRef } from 'react';
import styles from './landing.module.css';

const POSTER = '/crisis/hero-warroom.jpg?v=1';
const VIDEO = '/crisis/hero-warroom.mp4?v=1';

type NetInfo = { saveData?: boolean; effectiveType?: string };

function videoAllowed(): boolean {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (!window.matchMedia('(pointer: fine) and (min-width: 1024px)').matches) return false;
  const net = (navigator as Navigator & { connection?: NetInfo }).connection;
  if (net?.saveData === true) return false;
  if (net?.effectiveType && net.effectiveType !== '4g') return false;
  return true;
}

export default function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!videoAllowed()) return;
    let cancelled = false;
    let idle = 0;
    let timer = 0;

    const start = () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      const v = video.current;
      if (!v || v.getAttribute('src')) return;
      v.src = VIDEO;
      void v.play().catch(() => {});
    };
    const schedule = () => {
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
      if (w.requestIdleCallback) idle = w.requestIdleCallback(start, { timeout: 2500 });
      else timer = window.setTimeout(start, 1200);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') schedule(); };

    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
    document.addEventListener('visibilitychange', onVisible);

    // Paused as soon as the hero is off the screen, so the rest of the page scrolls freely.
    const v = video.current;
    const seen = new IntersectionObserver(([e]) => {
      if (!v?.getAttribute('src')) return;
      if (e.isIntersecting) void v.play().catch(() => {});
      else v.pause();
    });
    if (v) seen.observe(v);

    return () => {
      cancelled = true;
      window.removeEventListener('load', schedule);
      document.removeEventListener('visibilitychange', onVisible);
      seen.disconnect();
      const w = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (idle && w.cancelIdleCallback) w.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div className={styles.heroVideo} aria-hidden="true">
      {/* No src until videoAllowed() and the page has settled: until then only the poster loads. */}
      <video ref={video} poster={POSTER} muted loop playsInline preload="none" />
    </div>
  );
}
