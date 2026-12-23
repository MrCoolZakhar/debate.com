'use client';
// The moving numbers inside the /crisis hero drawing (Peter, 22 Dec 2026: "animate the data"): clocks that run, amounts that change and
// crisis news that keeps coming, so the dashboard looks in use. The server HTML shows the first value of each, and nothing moves for
// prefers-reduced-motion or in a background tab.

import { useEffect, useState, type ReactNode } from 'react';
import styles from './landing.module.css';

function useTick(ms: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = window.setInterval(() => { if (!document.hidden) setN((v) => v + 1); }, ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return n;
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** A speaking clock counting down, starting over at the end. */
export function CountDown({ from }: { from: number }) {
  const t = useTick(1000);
  return <>{mmss(from - (t % from))} left</>;
}

/** The bar of a caucus, filling with its clock. */
export function RunningBar({ start, seconds, height, radius }: { start: number; seconds: number; height: string; radius: string }) {
  const t = useTick(1000);
  const pct = start + ((t % seconds) / seconds) * (100 - start);
  return <div style={{ height, width: `${pct}%`, borderRadius: radius, background: 'linear-gradient(90deg, #4C8A62, #9CC1A8)', transition: 'width 1s linear' }} />;
}

/** The time in the crisis: a minute passes every three seconds. */
export function CrisisClock() {
  const t = useTick(3000);
  return <>Wed 24 Oct 1962, 19:{String(40 + (t % 20)).padStart(2, '0')}</>;
}

/** Walks through a few values; each new one rolls in. */
export function Changing({ values, every }: { values: ReactNode[]; every: number }) {
  const t = useTick(every);
  return <span key={t} className={t ? styles.roll : undefined} style={{ display: 'inline-block' }}>{values[t % values.length]}</span>;
}
