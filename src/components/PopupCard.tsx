'use client';

// ── ONE POP-UP (Peter, 23 Dec 2026) ──────────────────────────────────────────
// A white card in the middle on a laptop, a sheet from the bottom edge on a phone (the phone
// part lives in ModalOverlay, so every pop-up built on it gets it). Title, a round close
// button, the content, and the buttons at the bottom right (full width on a phone).
//
// The corners are concentric: the card is 28 round with 16 of padding, so what touches its
// edge is 12 round (28 - 16), and the gap is the same along the side and round the corner.
// Put a full-width field, picture or button inside with POPUP_INNER_RADIUS.
//
// Never open one on top of another: swap the content and pass `onBack`.

import type { ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { ModalOverlay, MODAL_PANEL_MAX_HEIGHT } from '@/components/ModalOverlay';

export const POPUP_RADIUS = 28;
export const POPUP_PADDING = 16;
export const POPUP_INNER_RADIUS = POPUP_RADIUS - POPUP_PADDING;

const CSS = `
.gv-pop{position:relative;display:flex;flex-direction:column;background:#FFFFFF;color:#1C1410;font-family:var(--font-brand),sans-serif;border-radius:${POPUP_RADIUS}px;box-shadow:0 1px 2px rgba(60,44,20,.10),0 30px 70px -24px rgba(40,28,12,.55)}
.gv-pop-h{display:flex;align-items:flex-start;gap:10px;padding:${POPUP_PADDING + 4}px 60px 10px ${POPUP_PADDING + 6}px}
.gv-pop-h h2{margin:0;font-size:22px;font-weight:800;line-height:1.2;letter-spacing:-.02em;overflow-wrap:anywhere;text-wrap:balance}
.gv-pop-sub{margin:3px 0 0;font-size:15.5px;font-weight:600;line-height:1.35;color:#5F5449;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
/* A picture that stands on the card's top edge: it takes no row of its own (Peter, 29 Dec 2026). */
.gv-pop-art{position:absolute;inset-inline-start:10px;top:-46px;width:124px;height:124px;pointer-events:none;z-index:1}
.gv-pop-art>*{width:100%!important;height:100%!important;margin:0!important}
.gv-pop-h.has-art{min-height:84px;padding-inline-start:146px}
.gv-pop-x{position:absolute;top:12px;inset-inline-end:12px;z-index:2;width:32px;height:32px;padding:0;border:0;border-radius:999px;display:grid;place-items:center;background:#F1ECE1;color:#1C1410;cursor:pointer;transition:background-color 140ms ease,transform 120ms ease}
.gv-pop-x::after{content:"";position:absolute;inset:-8px}
.gv-pop-x:hover{background:#E7DFCE}.gv-pop-x:active{transform:scale(.94)}
.gv-pop-x:focus{outline:none}.gv-pop-x:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.gv-pop-back{position:relative;top:auto;inset-inline-end:auto;flex:none;margin-top:-2px}
.gv-pop-b{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:4px ${POPUP_PADDING}px ${POPUP_PADDING}px}
.gv-pop-f{flex:none;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;padding:4px ${POPUP_PADDING}px ${POPUP_PADDING}px}
@media (max-width:639px){.gv-pop-f{flex-direction:column-reverse}.gv-pop-f>*{width:100%}}
`;

export default function PopupCard({ title, onClose, onBack, children, footer, width = 480, closeOnEscape = true, bodyClassName = '', art, sub }: {
  title: string;
  onClose: () => void;
  /** Shows a back arrow before the title, for the second screen of the same pop-up. */
  onBack?: () => void;
  children?: ReactNode;
  /** The buttons (`CrispButton`), the main one last. */
  footer?: ReactNode;
  width?: number;
  closeOnEscape?: boolean;
  bodyClassName?: string;
  /** A `GavelIcon` that overlaps the top edge of the card, beside the title. */
  art?: ReactNode;
  /** One line under the title. */
  sub?: ReactNode;
}) {
  return (
    <ModalOverlay onClose={onClose} closeOnEscape={closeOnEscape} label={title}>
      <div className="gv-pop" style={{ width, maxWidth: 'calc(100vw - 32px)', maxHeight: MODAL_PANEL_MAX_HEIGHT }}>
        <style>{CSS}</style>
        {art && <div className="gv-pop-art" aria-hidden>{art}</div>}
        <div className={`gv-pop-h${art ? ' has-art' : ''}`}>
          {onBack && <button type="button" className="gv-pop-x gv-pop-back" onClick={onBack} aria-label="Back"><ArrowLeft size={17} strokeWidth={2.4} aria-hidden /></button>}
          <div className="min-w-0"><h2>{title}</h2>{sub && <p className="gv-pop-sub">{sub}</p>}</div>
        </div>
        <button type="button" className="gv-pop-x" onClick={onClose} aria-label="Close"><X size={17} strokeWidth={2.6} aria-hidden /></button>
        {children != null && <div className={`gv-pop-b ${bodyClassName}`}>{children}</div>}
        {footer && <div className="gv-pop-f">{footer}</div>}
      </div>
    </ModalOverlay>
  );
}
