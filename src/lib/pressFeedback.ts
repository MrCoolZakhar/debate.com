// Every button answers the moment it is pressed (Christian, 27 Dec 2026).
//
// On a slow connection a press used to look ignored until the next page or the answer arrived.
// This is ONE listener for the whole site, started before React by src/instrumentation-client.ts:
// after 200 ms without an answer the pressed button or link shows a small circle, keeps its size,
// and ignores a second press until the wait is over. On a good connection it never shows.
//
// What counts as waiting, and nothing else does:
//   - a page change that has started (Next's onRouterTransitionStart) until the address changes
//   - a request to our database, functions or /api that began just after the press
//   - a pop-up's code that began loading just after the press
//
// What counts as answered, so no circle shows: the press opened something, changed the page's
// text, or the button already shows its own busy state ("Saving...", a spinner).
//
// The circle is drawn in its own fixed layer above the page, never inside the button, so React's
// markup and the button's layout are untouched. Never on the live committee screens.

const SHOW_AFTER_MS = 200;
/** A request, a page change or a code download this soon after a press belongs to that press. */
const OWNED_MS = 400;
/** The next step of the same action (check, then save, then open the page). */
const CHAIN_MS = 250;
/** Never leave a circle turning for good. */
const GIVE_UP_MS = 30_000;

const LIVE_ROOMS = /^\/(chair|delegate|advisor|voting)(\/|$)/;
/** Requests the site makes by itself, never because of a press. */
const BACKGROUND = /\/rpc\/(record_|report_|my_live_rooms|server_now|mark_items_seen|mark_gift_seen)|\/api\/conference-view|\/auth\/v1\/token/;
const PRESSABLE = 'a[href],button,[role="button"],input[type="submit"]';

type Press = {
  el: HTMLElement;
  at: number;
  href: string;
  text: string;
  requests: number;
  code: number;
  navigating: boolean;
  settledAt: number;
  answered: boolean;
  shown: boolean;
};

let press: Press | null = null;
let layer: HTMLDivElement | null = null;
let ticking = false;

const waiting = (p: Press) => p.requests > 0 || p.code > 0 || p.navigating;
const live = () => LIVE_ROOMS.test(window.location.pathname);

function clear() {
  if (press) {
    press.el.removeAttribute('data-gv-waiting');
    if (press.shown) press.el.removeAttribute('aria-busy');
  }
  press = null;
  if (layer) layer.style.display = 'none';
}

/** The button changed its own words or shows its own spinner: the page has its own busy state. */
function hasOwnBusyState(p: Press): boolean {
  if (p.shown) return false;
  if (p.el.getAttribute('aria-busy') === 'true') return true;
  if (p.el.querySelector('.animate-spin')) return true;
  return (p.el.textContent ?? '') !== p.text;
}

function show(p: Press) {
  const box = p.el.getBoundingClientRect();
  if (!box.width || !box.height) return;
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'gv-press-circle';
    layer.setAttribute('aria-hidden', 'true');
    layer.appendChild(document.createElement('i'));
    document.body.appendChild(layer);
  }
  // A card (a conference, a big tile) keeps its picture and words: the circle sits on a small white disc.
  const card = box.height > 84;
  layer.style.color = card ? '#1B3828' : window.getComputedStyle(p.el).color;
  layer.classList.toggle('is-card', card);
  const size = card ? 24 : Math.max(12, Math.min(20, Math.round(box.height * 0.45)));
  layer.style.setProperty('--gv-press-size', `${size}px`);
  p.el.setAttribute('data-gv-waiting', card ? 'card' : 'button');
  p.el.setAttribute('aria-busy', 'true');
  p.shown = true;
}

/** Keep the circle on its button while the page scrolls, and off it when something covers the button. */
function place(p: Press) {
  if (!layer) return;
  const box = p.el.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const top = document.elementFromPoint(x, y);
  const visible = !!top && (p.el.contains(top) || top.contains(p.el));
  layer.style.display = visible ? 'flex' : 'none';
  layer.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
}

function tick() {
  const p = press;
  if (!p) { ticking = false; return; }
  const now = performance.now();
  if (p.navigating && window.location.href !== p.href) p.navigating = false;
  const idle = !waiting(p);
  const over = !p.el.isConnected
    || window.location.href !== p.href
    || now - p.at > GIVE_UP_MS
    || p.answered
    || (idle && now - p.at > OWNED_MS && now - p.settledAt > (p.shown ? 80 : CHAIN_MS));
  if (over) {
    clear();
    ticking = false;
    return;
  }
  if (!p.shown && waiting(p) && now - p.at >= SHOW_AFTER_MS) {
    if (hasOwnBusyState(p)) { clear(); ticking = false; return; }
    show(p);
  }
  if (p.shown) place(p);
  window.requestAnimationFrame(tick);
}

function begin(el: HTMLElement) {
  clear();
  press = {
    el, at: performance.now(), href: window.location.href, text: el.textContent ?? '',
    requests: 0, code: 0, navigating: false, settledAt: 0, answered: false, shown: false,
  };
  if (!ticking) { ticking = true; window.requestAnimationFrame(tick); }
}

/**
 * The press this new piece of work belongs to, or null when the page started it by itself. A page
 * change may join at any time while the press is still waiting; a request may not, or a page that
 * refreshes itself in the background would keep the circle turning.
 */
function owner(whileWaiting: boolean): Press | null {
  const p = press;
  if (!p) return null;
  const now = performance.now();
  if ((whileWaiting && waiting(p)) || now - p.at <= OWNED_MS || now - p.settledAt <= CHAIN_MS) return p;
  return null;
}

/** Called by Next at the start of every page change, from a link or from code. */
export function pressNavigationStarted(url: string, kind: string) {
  try {
    if (kind === 'traverse') { clear(); return; }
    const p = owner(true);
    if (!p) return;
    const to = new URL(url, window.location.href);
    const from = new URL(window.location.href);
    if (to.pathname === from.pathname && to.search === from.search) return;
    p.navigating = true;
    p.answered = false;
  } catch { /* never break a page change */ }
}

function onPress(e: MouseEvent) {
  try {
    if (e.button !== 0 || live()) return;
    const from = e.target instanceof Element ? e.target : null;
    const el = from?.closest<HTMLElement>(PRESSABLE);
    if (!el) return;
    if (press && press.el === el && press.shown) {
      // A second press while the first one is still working.
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (el instanceof HTMLAnchorElement && (el.target === '_blank' || el.hasAttribute('download'))) return;
    begin(el);
  } catch { /* never break a press */ }
}

function watchRequests() {
  const original = window.fetch;
  window.fetch = function pressAwareFetch(this: unknown, ...args: Parameters<typeof fetch>) {
    const result = original.apply(window, args);
    try {
      const url = typeof args[0] === 'string' ? args[0] : args[0] instanceof URL ? args[0].href : args[0].url;
      const ours = /\/(rest|functions|storage|auth)\/v1\//.test(url) || /^(https?:\/\/[^/]+)?\/api\//.test(url);
      const p = ours && !BACKGROUND.test(url) ? owner(false) : null;
      if (p) {
        p.requests += 1;
        const done = () => { p.requests -= 1; p.settledAt = performance.now(); };
        result.then(done, done);
      }
    } catch { /* the request itself is never touched */ }
    return result;
  };
}

function watchPage() {
  new MutationObserver((records) => {
    const p = press;
    if (!p || p.shown) return;
    const early = performance.now() - p.at < SHOW_AFTER_MS;
    for (const r of records) {
      if (r.type === 'childList') {
        for (const n of Array.from(r.addedNodes)) {
          if (n instanceof HTMLScriptElement && n.src.includes('/_next/')) {
            if (!early) continue;
            p.code += 1;
            const done = () => { p.code -= 1; p.settledAt = performance.now(); };
            n.addEventListener('load', done, { once: true });
            n.addEventListener('error', done, { once: true });
          } else if (early && !p.navigating && n instanceof HTMLElement && document.body.contains(n) && !p.el.contains(n) && n !== layer) {
            p.answered = true;
          }
        }
      } else if (early && r.type === 'attributes' && r.target === p.el) {
        // aria-expanded, aria-pressed, aria-checked, aria-selected: the control moved.
        p.answered = true;
      } else if (r.type === 'characterData' && performance.now() - p.at < 50 && !p.el.contains(r.target)) {
        p.answered = true;
      }
    }
  }).observe(document.documentElement, {
    childList: true, subtree: true, characterData: true, attributes: true,
    attributeFilter: ['aria-expanded', 'aria-pressed', 'aria-checked', 'aria-selected'],
  });
}

const CSS = `
[data-gv-waiting="button"]{color:transparent!important;cursor:progress!important}
[data-gv-waiting="button"]>*{visibility:hidden!important}
[data-gv-waiting="card"]{cursor:progress!important}
.gv-press-circle{position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;display:none;align-items:center;justify-content:center}
.gv-press-circle.is-card{width:48px;height:48px;border-radius:9999px;background:#FFFFFF;box-shadow:0 6px 18px rgba(28,20,16,0.24)}
.gv-press-circle i{display:block;width:var(--gv-press-size);height:var(--gv-press-size);border-radius:9999px;border:2.5px solid currentColor;border-right-color:transparent;border-bottom-color:transparent;animation:gv-press-turn .8s linear infinite}
@keyframes gv-press-turn{to{transform:rotate(1turn)}}
@media (prefers-reduced-motion:reduce){.gv-press-circle i{animation-duration:2.4s}}
`;

let started = false;

export function startPressFeedback() {
  if (started || typeof window === 'undefined' || typeof MutationObserver === 'undefined') return;
  started = true;
  try {
    const style = document.createElement('style');
    style.id = 'gv-press-feedback';
    style.textContent = CSS;
    document.head.appendChild(style);
    window.addEventListener('click', onPress, true);
    // Back from another site (Stripe, a payment link): the page comes back as it was left.
    window.addEventListener('pageshow', (e) => { if (e.persisted) clear(); });
    watchRequests();
    watchPage();
  } catch { /* the site works the same without it */ }
}
