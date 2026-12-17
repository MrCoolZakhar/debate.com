'use client';

/**
 * The one-step walkthrough that replaced the launch track's tour (owner,
 * 17 Dec 2026): the organiser's left menu is lit and a small card beside it
 * says what lives there. "Got it" ends it and stamps the tour
 * (markOrganiserVisit 'tour' stamps Communications and Store together, so
 * the old checklist's two steps are done too).
 *
 * Finding the menu: manage/[slug]/layout.tsx draws it, and this file may not
 * touch that one, so it is found in the DOM: the <aside> that holds the link
 * to /manage/<slug>/communications. That rail is the collapsed icon rail
 * (it opens on hover, which only the layout can do), so the whole rail is
 * lit and the card names what is inside. Under 768px the rail is hidden and
 * the menu button (aria-label "Open menu") is lit instead. If neither can
 * be found the card still shows, with nothing lit.
 *
 * Never stacked over another pop-up (CLAUDE.md): it waits until no
 * aria-modal dialog has been open for 700 ms (the founders' welcome comes
 * first), watching with a MutationObserver (no polling) that lets go once the
 * card is shown. Reads the DOM and writes nothing; positions are measured on mount, resize, scroll and when the rail
 * itself changes size.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { markOrganiserVisit } from '@/lib/organiserVisits';

type Rect = { x: number; y: number; w: number; h: number };
type Target = { el: HTMLElement; kind: 'rail' | 'menu' };

const CLEAR_FOR_MS = 700;
const CARD_W = 300;

const CSS = `
.lt-wk-ring{position:fixed;z-index:10040;pointer-events:none;border-radius:32px;box-shadow:0 0 0 2px #EED98A,0 0 14px 3px rgba(238,217,138,.55),0 0 0 9999px rgba(28,20,16,.38);animation:lt-wk-glow 1.9s ease-in-out infinite alternate}
.lt-wk-ring.menu{border-radius:16px}
.lt-wk-card{position:fixed;z-index:10041;width:${CARD_W}px;max-width:calc(100vw - 24px);box-sizing:border-box;background:#FFFFFF;border-radius:18px;padding:18px 18px 16px;box-shadow:0 0 0 1px rgba(27,56,40,.08),0 26px 50px -18px rgba(28,20,16,.55);font-family:var(--font-brand),sans-serif;color:#1C1410;animation:lt-wk-in .28s cubic-bezier(.22,1,.36,1) both}
.lt-wk-card h3{margin:0 0 6px;font-size:18px;font-weight:800;letter-spacing:-.01em;line-height:1.2}
.lt-wk-card p{margin:0 0 14px;font-size:14px;line-height:1.5;color:color-mix(in srgb,#1C1410 78%,#fff)}
.lt-wk-card button{height:40px;padding:0 20px;border-radius:10px;border:0;cursor:pointer;font:600 14px var(--font-brand),sans-serif;color:#EED98A;background:linear-gradient(135deg,#1B3828,#2A5A3C);box-shadow:0 2px 4px rgba(27,56,40,.16),0 8px 18px rgba(27,56,40,.2)}
.lt-wk-card button:active{transform:scale(.97)}
.lt-wk-card button:focus{outline:none}
.lt-wk-card button:focus-visible{outline:3px solid #B6871F;outline-offset:2px}
.lt-wk-card.rail:before{content:"";position:absolute;left:-7px;top:26px;width:14px;height:14px;background:#fff;transform:rotate(45deg);border-radius:2px}
@keyframes lt-wk-glow{from{box-shadow:0 0 0 2px #EED98A,0 0 8px 1px rgba(238,217,138,.35),0 0 0 9999px rgba(28,20,16,.38)}to{box-shadow:0 0 0 2px #EED98A,0 0 26px 8px rgba(238,217,138,.85),0 0 0 9999px rgba(28,20,16,.38)}}
@keyframes lt-wk-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.lt-wk-ring,.lt-wk-card{animation:none}}
`;

function findTarget(slug: string): Target | null {
  const link = document.querySelector(`a[href="/manage/${slug}/communications"]`);
  const aside = link?.closest('aside') as HTMLElement | null;
  if (aside && aside.getBoundingClientRect().width > 0) return { el: aside, kind: 'rail' };
  const btn = document.querySelector<HTMLElement>('button[aria-label="Open menu"], button[aria-label="Close menu"]');
  if (btn && btn.getBoundingClientRect().width > 0) return { el: btn, kind: 'menu' };
  return null;
}

function rectOf(el: Element): Rect {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

export function SidebarWalkthrough({ conferenceId, slug, onDone }: {
  conferenceId: string;
  slug: string;
  /** Called after the tour is stamped: the dashboard marks it done at once. */
  onDone: () => void;
}) {
  const [clear, setClear] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { setMounted(true); }, []); // eslint-disable-line react-hooks/set-state-in-effect

  // Wait for a quiet screen: no dialog open for CLEAR_FOR_MS in a row. Nothing polls: a
  // MutationObserver wakes the check only when the page changes (a dialog opening or closing
  // is a node or an aria-modal change), and it disconnects for good the moment the card is shown.
  useEffect(() => {
    let timer = 0;
    let raf = 0;
    let shown = false;
    const modalOpen = () => !!document.querySelector('[aria-modal="true"]:not([data-lt-walk])');
    const check = () => {
      raf = 0;
      if (shown) return;
      if (modalOpen()) {
        window.clearTimeout(timer);
        timer = 0;
        return;
      }
      if (timer) return; // already counting a quiet stretch
      timer = window.setTimeout(() => {
        timer = 0;
        if (shown || modalOpen()) return;
        shown = true;
        mo.disconnect();
        setClear(true);
      }, CLEAR_FOR_MS);
    };
    const mo = new MutationObserver(() => { if (!raf && !shown) raf = requestAnimationFrame(check); });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal'] });
    check();
    return () => {
      shown = true;
      mo.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, []);

  // Find the menu once the screen is quiet and keep its rectangle current.
  useEffect(() => {
    if (!clear) return;
    let raf = 0;
    const watch: { ro: ResizeObserver | null; el: HTMLElement | null } = { ro: null, el: null };
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const t = findTarget(slug);
        setTarget(prev => (prev?.el === t?.el && prev?.kind === t?.kind ? prev : t));
        setRect(t ? rectOf(t.el) : null);
        if (t && t.el !== watch.el) {
          watch.ro?.disconnect();
          watch.ro = new ResizeObserver(measure);
          watch.ro.observe(t.el);
          watch.el = t.el;
        }
      });
    };
    measure();
    const settle = window.setTimeout(measure, 450);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
      watch.ro?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [clear, slug]);

  const finish = () => {
    void markOrganiserVisit(conferenceId, 'tour');
    onDone();
  };

  useEffect(() => {
    if (!clear) return;
    const f = requestAnimationFrame(() => btnRef.current?.focus());
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); finish(); } };
    window.addEventListener('keydown', onKey, true);
    return () => { cancelAnimationFrame(f); window.removeEventListener('keydown', onKey, true); };
    // finish only reads props that do not change while shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clear]);

  if (!mounted || !clear) return null;

  const kind = target?.kind ?? null;
  const vw = typeof window === 'undefined' ? 1200 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
  let cardStyle: React.CSSProperties;
  if (rect && kind === 'rail') {
    cardStyle = { left: Math.min(rect.x + rect.w + 20, vw - CARD_W - 12), top: Math.max(12, Math.min(rect.y + 28, vh - 220)) };
  } else if (rect && kind === 'menu') {
    cardStyle = { left: Math.max(12, Math.min(rect.x, vw - CARD_W - 12)), top: rect.y + rect.h + 16 };
  } else {
    cardStyle = { left: 96, top: 120 };
  }
  const title = kind === 'menu' ? 'Your Menu Is Here' : 'Your Menu Lives Here';
  const line = kind === 'menu'
    ? 'Open it for Communications, the Store, Financials and Settings.'
    : 'Communications is your emails, the Store is spotlights and email packs, Financials is your payments, and Settings is everything else.';

  return createPortal(
    <div data-lt-walk>
      <style>{CSS}</style>
      {rect && (
        <div
          className={`lt-wk-ring${kind === 'menu' ? ' menu' : ''}`}
          style={{ left: rect.x - 6, top: rect.y - 6, width: rect.w + 12, height: rect.h + 12 }}
          aria-hidden
        />
      )}
      <div
        className={`lt-wk-card${kind === 'rail' ? ' rail' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lt-wk-title"
        data-lt-walk
        style={cardStyle}
      >
        <h3 id="lt-wk-title">{title}</h3>
        <p>{line}</p>
        <button ref={btnRef} type="button" onClick={finish}>Got it</button>
      </div>
    </div>,
    document.body,
  );
}
