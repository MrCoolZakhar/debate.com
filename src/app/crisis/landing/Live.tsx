'use client';
// The one thing that moves by itself in the /crisis hero drawing: the speaker's clock (Peter, 23 Dec 2026: "so much moving on the
// dashboard"; the running news, amounts and dates are gone). Still for prefers-reduced-motion and in a background tab.

import { useEffect, useState } from 'react';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** A speaking clock counting down, starting over at the end. */
export function CountDown({ from }: { from: number }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = window.setInterval(() => { if (!document.hidden) setT((v) => v + 1); }, 1000);
    return () => window.clearInterval(id);
  }, []);
  return <>{mmss(from - (t % from))} left</>;
}
