'use client';

// ── The house modal backdrop ──────────────────────────────────────────────────
//
// One implementation, shared by every dimmed-backdrop dialog in the app. There
// used to be four byte-identical copies of this (CommitteeEditorModal,
// manage/allocations/page.tsx, manage/allocations/delegationShared.tsx,
// manage/documents/page.tsx); they all delegate here now so behaviour that
// belongs to *every* modal only has to be written once.
//
// What every ModalOverlay gets for free:
//   • background scroll lock (`useScrollLock`) — reference counted, so a confirm
//     stacked on a drawer does not release the drawer's lock when it closes
//   • Escape to dismiss, routed to the TOP-MOST overlay only, so one Escape
//     never collapses a whole stack of nested dialogs
//   • `role="dialog"` + `aria-modal` on the backdrop
//
//   • a backdrop that SCROLLS, so a dialog taller than the screen is never cut
//     off at both ends with its buttons out of reach (20 Sep 2026 phone audit)
//   • safe-area padding, so a panel never sits under the notch or the home bar
//
// It is deliberately NOT used for dropdowns, typeaheads, tooltips or hover
// cards — those are non-modal floating layers that must keep the page scrolling
// (see the PaymentMenu portal pattern in AGENTS.md).

import { useEffect, useRef } from 'react';
import Portal from '@/components/Portal';
import { useScrollLock } from '@/hooks/useScrollLock';

// Escape stack. Mounting order is the visual stacking order here (a nested
// modal always mounts after its parent), so the last registered handler is the
// top-most one and is the only one Escape reaches.
const escapeStack: Array<{ close: () => void }> = [];

let escapeBound = false;
function onDocumentKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape') return;
  const top = escapeStack[escapeStack.length - 1];
  if (!top) return;
  // An open dropdown or calendar takes this Escape and closes itself.
  if (document.querySelector('[data-gsel-popover], [data-datepicker-popover]')) return;
  e.stopPropagation();
  top.close();
}

/**
 * Register a dismissable modal on the shared Escape stack.
 *
 * `ModalOverlay` uses this internally. It is exported for the surfaces that
 * cannot delegate their whole backdrop — `ModalShell` in the live status
 * modals renders a `w-full` card that relies on being a direct flex child, so
 * wrapping it in ModalOverlay's shrink-to-fit div would collapse its width.
 * Those surfaces call this plus `useScrollLock` and keep their own markup.
 *
 * Sharing ONE stack is the point: two independent Escape handlers would both
 * fire for a single keypress and close a dialog the user could not see.
 */
export function useModalEscape(onClose: () => void, enabled: boolean = true) {
  /* The latest `onClose` is parked in a ref so the listener effect below can
     depend only on `enabled`. Assigned in an effect rather than during render:
     writing a ref while rendering is a lint error and is genuinely unsound
     under concurrent rendering, where a render can be thrown away. The stack
     entry closes over the ref, not the value, so it always calls the current
     handler even though it was pushed once on mount. */
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    if (!enabled) return;
    const entry = { close: () => closeRef.current() };
    escapeStack.push(entry);
    if (!escapeBound) {
      document.addEventListener('keydown', onDocumentKeyDown, true);
      escapeBound = true;
    }
    return () => {
      const i = escapeStack.indexOf(entry);
      if (i !== -1) escapeStack.splice(i, 1);
      if (escapeStack.length === 0 && escapeBound) {
        document.removeEventListener('keydown', onDocumentKeyDown, true);
        escapeBound = false;
      }
    };
  }, [enabled]);
}

/* ── The backdrop's own layout ───────────────────────────────────────────────
 *
 * It used to be `fixed inset-0 flex items-center justify-center` with NO
 * overflow, over a locked page. A dialog taller than the window was therefore
 * centred on an unscrollable box: it was cut at BOTH ends and its footer
 * buttons could not be reached at all. That is the shape of most organiser
 * dialogs on a 375x812 phone, and of any dialog on a short laptop window.
 *
 * Two changes fix it for every call site at once:
 *
 *  • the backdrop scrolls (`overflow-y:auto`), with `overscroll-behavior:
 *    contain` so a flick at the end of the dialog does not start scrolling
 *    whatever is behind it.
 *
 *  • the panel centres with `margin:auto` instead of `items/justify-center`.
 *    On a panel that FITS the two are identical, so desktop is unchanged; on a
 *    panel that does not, an auto margin resolves to 0 against negative free
 *    space, so the panel starts at the top edge and every pixel of it is
 *    scrollable. Flex centering instead splits the overflow across both edges
 *    and puts the top of the dialog above the scroll origin, where nothing can
 *    reach it. This is the whole bug.
 *
 * The panel wrapper also carries the safe-area insets, so a full-height dialog
 * clears the notch and the home indicator. It is a transparent wrapper, so this
 * is a gap around the card, not padding inside it.
 */
const MODAL_CSS = `
.gv-modal-backdrop{
  position:fixed; inset:0; z-index:50; display:flex;
  overflow-y:auto; overscroll-behavior:contain; -webkit-overflow-scrolling:touch;
  --gv-modal-gutter: calc(88px + env(safe-area-inset-top,0px) + env(safe-area-inset-bottom,0px));
}
.gv-modal-panel{ margin:auto; min-width:0; max-width:100%;
  padding-top:env(safe-area-inset-top,0px);
  padding-bottom:env(safe-area-inset-bottom,0px);
  padding-left:env(safe-area-inset-left,0px);
  padding-right:env(safe-area-inset-right,0px);
}
/* On a phone every pop-up is a sheet from the bottom edge (Peter, 23 Dec 2026). Whatever card
   is inside spans the width and keeps only its top corners; the notch and home bar stay clear. */
@media (max-width:639px){
  .gv-modal-backdrop{ padding:0 !important; --gv-modal-gutter: calc(44px + env(safe-area-inset-top,0px)); }
  .gv-modal-panel{ margin:auto 0 0; width:100%; padding:calc(44px + env(safe-area-inset-top,0px)) 0 0; animation:gv-sheet-in 260ms cubic-bezier(.32,.72,0,1); }
  .gv-modal-panel > :not(style){ width:100% !important; max-width:none !important; border-radius:28px 28px 0 0 !important; padding-bottom:max(var(--gv-sheet-pb,16px), env(safe-area-inset-bottom,0px)); }
  .gv-modal-panel > .gv-pop{ --gv-sheet-pb:0px; }
}
@keyframes gv-sheet-in{ from{ transform:translateY(40px); opacity:0 } }
@media (prefers-reduced-motion:reduce){ .gv-modal-panel{ animation:none } }
`;

/**
 * The height a dialog CARD should cap itself at, when it wants its own inner
 * scroll (a fixed header or a sticky footer that must stay put) rather than
 * riding the backdrop's.
 *
 * Use it with `overflowY: 'auto'` on the same element:
 *
 * ```tsx
 * <div style={{ maxHeight: MODAL_PANEL_MAX_HEIGHT, overflowY: 'auto' }}>
 * ```
 *
 * It reads `--gv-modal-gutter` off the backdrop, which is the house `py-10`
 * plus the notch and the home indicator. Hand-written `85dvh` /
 * `calc(100dvh - 80px)` caps are the same idea re-derived per call site and
 * getting the safe area wrong; they were replaced by this.
 *
 * The gutter is the DEFAULT padding, not a measurement: a call site that
 * overrides `paddingClassName` with less vertical padding simply gets a
 * slightly shorter card than it could have. Nothing is ever cut off, because
 * the backdrop scrolls either way.
 */
export const MODAL_PANEL_MAX_HEIGHT = 'calc(100dvh - var(--gv-modal-gutter, 88px))';

export interface ModalOverlayProps {
  children: React.ReactNode;
  onClose: () => void;
  /** Set false for a blocking surface that must not be dismissed with Escape. */
  closeOnEscape?: boolean;
  /** Backdrop padding. The three ex-copies used `px-4`; the house default adds `py-10`. */
  paddingClassName?: string;
  /**
   * ARIA role for the backdrop. Pass `null` when the card inside already
   * declares its own `role="dialog"` / `role="alertdialog"`, so the tree does
   * not end up with two nested dialogs.
   */
  dialogRole?: 'dialog' | 'alertdialog' | null;
  labelledBy?: string;
  label?: string;
  /**
   * Backdrop colour: one warm brown everywhere (Peter, 23 Dec 2026).
   */
  scrimColor?: string;
}

export function ModalOverlay({
  children,
  onClose,
  closeOnEscape = true,
  paddingClassName = 'px-4 py-10',
  dialogRole = 'dialog',
  labelledBy,
  label,
  scrimColor = 'rgba(40,30,16,0.55)',
}: ModalOverlayProps) {
  useScrollLock(true);
  // The same hook the stand-alone surfaces use, rather than a second copy of
  // the stack bookkeeping — one implementation, so the ordering rules cannot
  // drift apart between the two entry points.
  useModalEscape(onClose, closeOnEscape);
  // A text selection dragged out of the card ends in a click on the backdrop: only a press
  // that also started there closes the pop-up.
  const downOnBackdrop = useRef(false);

  // Portal'd to document.body / #fit-root: the manage layout's content wrapper
  // establishes its own stacking context (`relative z-10`), which traps
  // `position: fixed` descendants below the header (z-30) and sidebar (z-25).
  // Portaling out of that subtree is the only way the dim backdrop covers them.
  return (
    <Portal>
      <div
        role={dialogRole ?? undefined}
        aria-modal={dialogRole ? true : undefined}
        aria-labelledby={dialogRole && labelledBy ? labelledBy : undefined}
        aria-label={dialogRole && !labelledBy ? label : undefined}
        className={`gv-modal-backdrop ${paddingClassName}`}
        style={{ backgroundColor: scrimColor }}
        onPointerDown={(e) => { downOnBackdrop.current = e.target === e.currentTarget; }}
        onClick={(e) => { if (downOnBackdrop.current && e.target === e.currentTarget) onClose(); }}
      >
        <style>{MODAL_CSS}</style>
        <div className="gv-modal-panel" onClick={e => e.stopPropagation()}>{children}</div>
      </div>
    </Portal>
  );
}

export default ModalOverlay;
