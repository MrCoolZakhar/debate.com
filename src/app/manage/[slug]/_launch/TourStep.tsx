'use client';

/**
 * Step 7, "Take the One-Minute Tour": the two pages an organiser needs to know
 * about, Communications and the Store. First both left-menu items glow and a
 * dashed arrow runs from each tile to its menu item; then one bubble per page
 * beside its menu item. Finishing counts as visiting both pages: the same
 * stamps the pages write themselves (markOrganiserVisit, src/lib/organiserVisits.ts).
 *
 * Reads the menu's links by their href (the side rail in manage/[slug]/layout.tsx);
 * when the rail is not on screen (phones) the bubbles sit in the card instead.
 * Nothing here writes per frame: positions are measured on mount, resize and scroll.
 */

import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, Compass, Mail, Store } from 'lucide-react';
import { markOrganiserVisit } from '@/lib/organiserVisits';
import { GoButton } from './launchKit';
import type { LaunchData } from './launchTypes';

export const TOUR_CSS = `
.lt-t2{display:grid;grid-template-columns:1fr 1fr;gap:14px;max-width:760px}
@media (max-width:700px){.lt-t2{grid-template-columns:1fr}}
.lt-t2 .lt-tile h5{margin:0 0 4px;font-size:15px;font-weight:800;display:flex;align-items:center;gap:8px}
.lt-t2 .lt-tile h5 svg{width:20px;height:20px;color:#1B3828}
.lt-t2 .lt-tile p{margin:0;font-size:12.5px;color:var(--lt-soft);line-height:1.45}
.lt-t2 .lt-tile.lt-on{box-shadow:0 0 0 2px #EED98A,0 0 16px 3px rgba(238,217,138,.6)}
.lt-navglow{position:relative;z-index:1;background:#FFF8DE!important;box-shadow:0 0 0 2px #EED98A,0 0 18px 4px rgba(238,217,138,.75);animation:lt-glw 1.6s ease-in-out infinite}
.lt-tarr{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:55}
.lt-tarr path{fill:none;stroke:#B6871F;stroke-width:2.6;stroke-linecap:round;stroke-dasharray:7 7;animation:lt-dsh 1s linear infinite}
.lt-tbub{position:fixed;z-index:56;width:300px;background:#FFFDF6;border-radius:16px;padding:14px 16px;box-shadow:0 0 0 2px #EED98A,0 24px 44px -14px rgba(28,20,16,.45);animation:lt-popin .3s both;font-family:var(--font-brand),sans-serif;color:#1C1410}
.lt-tbub:before{content:"";position:absolute;left:-8px;top:30px;width:14px;height:14px;background:#FFFDF6;transform:rotate(45deg);box-shadow:-2px 2px 0 0 #EED98A}
.lt-tbub.lt-inline{position:relative;width:auto;max-width:420px;margin-top:14px}
.lt-tbub.lt-inline:before{display:none}
.lt-tbub .lt-eb{margin:0 0 4px;font-size:10.5px;color:#8A6614}
.lt-tbub b{font-size:16px;font-weight:800;display:block}
.lt-tbub p{margin:4px 0 12px;font-size:12.5px;color:var(--lt-soft);line-height:1.45}
.lt-tbub .lt-f{display:flex;align-items:center;gap:10px}
.lt-tbub .lt-f .lt-go{margin-left:auto}
`;

const PAGES = [
  { key: 'communications' as const, icon: Mail, tile: 'Emails', tileLine: 'What applicants get from you when they apply, are accepted, are allocated and pay, and how to change the words.', eb: '1 OF 2 · COMMUNICATIONS', title: 'Your Emails', line: 'Every email applicants get when they apply, are accepted, are allocated and pay. Change any of the words, add files, or switch one off.', open: 'Open Communications' },
  { key: 'store' as const, icon: Store, tile: 'Store', tileLine: 'Spotlights put you first in Explore, and email packs reach more delegates.', eb: '2 OF 2 · STORE', title: 'The Store', line: 'Spotlights put your conference first in Explore for the days you pick, and email packs reach more delegates.', open: 'Open the Store' },
];

type Rect = { x: number; y: number; w: number; h: number };
const rectOf = (el: Element | null): Rect | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};
/** The menu link for a page, in the desktop side rail first. */
const navLink = (slug: string, page: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`aside a[href="/manage/${slug}/${page}"]`)
  ?? document.querySelector<HTMLElement>(`a[href="/manage/${slug}/${page}"]`);

export function TourStep({ data, slug, onDone, renderFooter }: {
  data: LaunchData;
  slug: string;
  onDone: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  // 0 = the overview with arrows, 1 = Communications, 2 = Store.
  const [sub, setSub] = useState(0);
  const [rects, setRects] = useState<{ nav: (Rect | null)[]; tiles: (Rect | null)[] }>({ nav: [null, null], tiles: [null, null] });
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []); // eslint-disable-line react-hooks/set-state-in-effect

  // Glow the menu items that matter at this point of the tour.
  useEffect(() => {
    const els = PAGES.map(p => navLink(slug, p.key));
    els.forEach((el, i) => { if (el && (sub === 0 || sub === i + 1)) el.classList.add('lt-navglow'); });
    return () => { els.forEach(el => el?.classList.remove('lt-navglow')); };
  }, [slug, sub]);

  // Measure on mount, on every step and whenever the window moves.
  useLayoutEffect(() => {
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setRects({
        nav: PAGES.map(p => rectOf(navLink(slug, p.key))),
        tiles: PAGES.map(p => rectOf(document.querySelector(`[data-lt-tour="${p.key}"]`))),
      }));
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    const t = window.setTimeout(measure, 400); // after the card's entry animation
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [slug, sub]);

  function finish() {
    // One stamp for both pages (mark_organiser_visit 'tour').
    void markOrganiserVisit(data.conference.id, 'tour');
    onDone();
  }

  const railShown = rects.nav.every(Boolean);
  const page = sub > 0 ? PAGES[sub - 1] : null;
  const bubble = page && (
    <>
      <div className="lt-eb">{page.eb}</div>
      <b>{page.title}</b>
      <p>{page.line}</p>
      <div className="lt-f">
        <Link href={`/manage/${slug}/${page.key}`} className="lt-link focus:outline-none" onClick={() => markOrganiserVisit(data.conference.id, page.key)}>{page.open}</Link>
        <GoButton className="sm" onClick={() => (sub === 1 ? setSub(2) : finish())}>{sub === 1 ? 'Next' : 'Finish the tour'}</GoButton>
      </div>
    </>
  );

  let overlay: ReactNode = null;
  if (mounted && railShown) {
    if (sub === 0) {
      const paths = PAGES.map((p, i) => {
        const t = rects.tiles[i], n = rects.nav[i];
        if (!t || !n) return null;
        const x1 = t.x - 6, y1 = t.y + t.h / 2 + (i ? 14 : -14);
        const x2 = n.x + n.w + 12, y2 = n.y + n.h / 2;
        const bend = Math.max(80, (x1 - x2) / 2);
        return <path key={p.key} d={`M${x1} ${y1} C${x1 - bend} ${y1}, ${x2 + bend} ${y2}, ${x2} ${y2}`} markerEnd="url(#lt-ah)" />;
      });
      overlay = (
        <svg className="lt-tarr" aria-hidden>
          <defs>
            <marker id="lt-ah" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" style={{ fill: '#B6871F', stroke: 'none', animation: 'none' }} />
            </marker>
          </defs>
          {paths}
        </svg>
      );
    } else if (page) {
      const n = rects.nav[sub - 1]!;
      overlay = (
        <div className="lt-tbub" role="dialog" aria-label={page.title} style={{ left: n.x + n.w + 16, top: Math.max(12, n.y + n.h / 2 - 38) }}>
          {bubble}
        </div>
      );
    }
  }

  return (
    <>
      <div className="lt-t2">
        {PAGES.map((p, i) => {
          const Icon = p.icon;
          return (
            <div key={p.key} data-lt-tour={p.key} className={`lt-tile${sub === 0 || sub === i + 1 ? ' lt-on' : ''}`}>
              <h5><Icon strokeWidth={1.5} />{p.tile}</h5>
              <p>{p.tileLine}</p>
            </div>
          );
        })}
      </div>
      {/* No side rail on screen (a phone): the bubble sits in the card. */}
      {!railShown && page && <div className="lt-tbub lt-inline">{bubble}</div>}
      {mounted && overlay && createPortal(overlay, document.body)}
      {renderFooter(
        sub === 0
          ? <GoButton onClick={() => setSub(1)}><Compass strokeWidth={1.8} />Start the tour</GoButton>
          : sub === 1
            ? <GoButton onClick={() => setSub(2)}><ArrowRight strokeWidth={1.8} />Next</GoButton>
            : <GoButton onClick={finish}><Check strokeWidth={1.8} />Finish the tour</GoButton>,
        sub > 0 ? <button type="button" className="lt-link" onClick={() => setSub(s => s - 1)}>Back</button> : undefined,
      )}
    </>
  );
}
