'use client';

/**
 * The sections of a long guide, as one row of tabs at the top of the sheet
 * that stays in view while you read (Peter, 29 Dec 2026).
 *
 * The LIST comes from the server (`collectHeadings` walked the post's own JSX),
 * so it is in the HTML, costs no layout shift and works with JavaScript off.
 * This component adds the live mark on the section being read, keeps that tab
 * in view, and the arrows for a mouse. It writes nothing.
 *
 * On a laptop the row sticks at 84px, under SiteNav's fixed pill; the white
 * block above it (blog.css, data-stuck) hides the text passing behind the pill.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Heading } from './prose';

/** Fewer than this and a contents list is furniture, not navigation. */
export const TOC_MIN_HEADINGS = 4;

export default function ArticleToc({ items }: { items: Heading[] }) {
  const nav = useRef<HTMLElement>(null);
  const row = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState<string | null>(items[0]?.id ?? null);
  const [stuck, setStuck] = useState(false);
  const [more, setMore] = useState({ left: false, right: items.length > TOC_MIN_HEADINGS });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  }, []);

  // The section being read is the last heading above the foot of the tab row.
  useEffect(() => {
    const nodes = items.map((h) => document.getElementById(h.id)).filter((n): n is HTMLElement => n !== null);
    if (nodes.length === 0) return;
    let frame = 0;
    const recompute = () => {
      frame = 0;
      const bar = nav.current;
      if (!bar) return;
      const box = bar.getBoundingClientRect();
      setStuck(box.top <= parseFloat(getComputedStyle(bar).top) + 0.5);
      let current = nodes[0].id;
      for (const n of nodes) {
        if (n.getBoundingClientRect().top <= box.bottom + 60) current = n.id;
        else break;
      }
      setActive(current);
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(recompute); };
    const resized = () => { ask(); measure(); };
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', resized);
    resized();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', resized);
    };
  }, [items, measure]);

  // Keep the lit tab in view. Only the row moves, never the page.
  useEffect(() => {
    const el = row.current;
    const tab = el?.querySelector<HTMLElement>('[aria-current]');
    if (!el || !tab) return;
    el.scrollTo({ left: tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
  }, [active]);

  if (items.length < TOC_MIN_HEADINGS) return null;

  const slide = (way: 1 | -1) => row.current?.scrollBy({ left: way * row.current.clientWidth * 0.7, behavior: 'smooth' });

  return (
    <nav ref={nav} aria-label="Contents" className="gv-tabs" data-stuck={stuck} data-left={more.left} data-right={more.right}>
      <p className="sr-only">In this guide</p>
      <ol ref={row} onScroll={measure}>
        {items.map((h) => (
          <li key={h.id}>
            <a href={`#${h.id}`} aria-current={h.id === active ? 'location' : undefined}>
              <span>{h.label}</span>
            </a>
          </li>
        ))}
      </ol>
      <button type="button" className="gv-tabs-left" onClick={() => slide(-1)} aria-label="Earlier sections">
        <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <button type="button" className="gv-tabs-right" onClick={() => slide(1)} aria-label="Later sections">
        <ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" />
      </button>
    </nav>
  );
}
