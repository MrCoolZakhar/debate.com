// Gavelling Crisis map: the words for whatever marker is under the pointer (a unit, character or landmark, or a drawing
// handle), in the site's hint card. The markers are plain DOM (MapLibre positions them), so HoverHint cannot wrap them; one
// shared card reads the marker's aria-label instead of the browser's own title tooltip. It is kept inside the map and also
// opens on keyboard focus.

const TIPPED = '.wm-unit, .wm-char, .wm-lm, .wm-vtx, .wm-corner, .wm-mid, .wm-sighth, .wm-shape-handle';

export function createMarkerTip(host: HTMLElement): () => void {
  const stage = host.parentElement;
  if (!stage) return () => undefined;
  const tip = document.createElement('div');
  tip.setAttribute('aria-hidden', 'true');
  Object.assign(tip.style, {
    position: 'absolute', left: '0', top: '0', zIndex: '8', display: 'none', pointerEvents: 'none', boxSizing: 'border-box',
    width: 'max-content', maxWidth: '240px', padding: '7px 10px', borderRadius: '10px', background: '#FFFFFF', color: '#1C1410',
    font: '600 12.5px/1.35 var(--font-brand), Inter, sans-serif', textAlign: 'center', overflowWrap: 'anywhere',
    boxShadow: '0 0 0 1px rgba(27,56,40,0.08), 5px 6px 16px rgba(27,56,40,0.22)',
  });
  stage.appendChild(tip);
  let anchor: HTMLElement | null = null;
  const hide = () => { anchor = null; tip.style.display = 'none'; };
  const show = (el: HTMLElement) => {
    const text = el.getAttribute('aria-label');
    if (!text || el.dataset.drag) { hide(); return; }
    anchor = el;
    tip.textContent = text;
    tip.style.display = 'block';
    const s = stage.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const w = tip.offsetWidth; const h = tip.offsetHeight;
    const left = Math.max(6, Math.min(s.width - w - 6, r.left - s.left + r.width / 2 - w / 2));
    const above = r.top - s.top - h - 8;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(above >= 6 ? above : r.bottom - s.top + 8)}px`;
  };
  const tipped = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>(TIPPED) : null);
  const onOver = (e: PointerEvent) => {
    // Never while a button is held: a drag would carry the card along.
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const el = tipped(e.target);
    if (!el) hide();
    else if (el !== anchor) show(el);
  };
  const onFocus = (e: FocusEvent) => {
    const el = tipped(e.target);
    if (el && el.matches(':focus-visible')) show(el);
  };
  host.addEventListener('pointerover', onOver);
  host.addEventListener('pointerleave', hide);
  host.addEventListener('pointerdown', hide, true);
  host.addEventListener('wheel', hide, { passive: true, capture: true });
  host.addEventListener('focusin', onFocus);
  host.addEventListener('focusout', hide);
  return () => {
    host.removeEventListener('pointerover', onOver);
    host.removeEventListener('pointerleave', hide);
    host.removeEventListener('pointerdown', hide, true);
    host.removeEventListener('wheel', hide, { capture: true });
    host.removeEventListener('focusin', onFocus);
    host.removeEventListener('focusout', hide);
    tip.remove();
  };
}
