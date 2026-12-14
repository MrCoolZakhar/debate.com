'use client';
// Reads one query value that a notification sets (for example `?m=<meeting id>`), hands it to the page, then takes
// it out of the address so the next click on the same notice works again.

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';

function Reader({ name, onValue }: { name: string; onValue: (value: string) => void }) {
  const value = useSearchParams()?.get(name) ?? null;
  useEffect(() => {
    if (!value) return;
    onValue(value);
    const u = new URL(window.location.href);
    u.searchParams.delete(name);
    replaceUrlInPlace(u.toString());
  }, [value, name, onValue]);
  return null;
}

export default function ParamDeepLink({ name, onValue }: { name: string; onValue: (value: string) => void }) {
  return <Suspense fallback={null}><Reader name={name} onValue={onValue} /></Suspense>;
}

/** Scroll an element into view and ring it in crisis red for a moment. */
export function flashElement(el: HTMLElement, color: string): void {
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  const prev = { outline: el.style.outline, offset: el.style.outlineOffset, transition: el.style.transition };
  el.style.outline = `3px solid ${color}`;
  el.style.outlineOffset = '3px';
  window.setTimeout(() => {
    el.style.transition = 'outline-color 600ms ease';
    el.style.outlineColor = 'transparent';
    window.setTimeout(() => { el.style.outline = prev.outline; el.style.outlineOffset = prev.offset; el.style.transition = prev.transition; }, 650);
  }, 2200);
}

/** "?resources=1" from a resource notice: ring the block that holds the resources (the element with id="resources"). */
export function flashResourcesBlock(): void {
  window.setTimeout(() => {
    const el = document.getElementById('resources');
    if (!el) return;
    flashElement((el.parentElement?.closest('section') as HTMLElement | null) ?? el, '#8E2424');
  }, 80);
}
