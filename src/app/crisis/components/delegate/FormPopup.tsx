'use client';
// Gavelling Crisis: the pop-up the "Send a directive" form lives in (owner, 14 Dec 2026: the form is a pop-up opened by a clear button
// on the home, not a column of the page). The form stays MOUNTED while the pop-up is closed (hidden, never unmounted), so a draft being
// written, the autosave, the cooldown timer and an edit of a returned directive are never lost by closing it. Escape and a click on the
// scrim close it (the text is autosaved as a draft); a dropdown open inside it closes first. On a phone it fills the screen.

import { useEffect, useRef, type ReactNode } from 'react';
import Portal from '@/components/Portal';
import { CK, useScrollLock } from '../../crisisKit';

export default function FormPopup({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useScrollLock(open);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => {
      const title = panel.current?.querySelector<HTMLElement>('#dir-title');
      (title ?? panel.current)?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[data-crisis-popover], [data-gsel-popover]') || e.defaultPrevented) return;
      closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => { window.clearTimeout(t); document.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, [open]);

  return (
    <Portal>
      <div
        className="crisis-form-pop"
        style={{ display: open ? 'grid' : 'none', position: 'fixed', inset: 0, zIndex: 200, placeItems: 'center', fontFamily: CK.font }}
      >
        <style>{`
          .crisis-form-panel { width: min(760px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); display: flex; flex-direction: column; }
          @media (max-width: 639px) { .crisis-form-panel { width: 100vw; max-height: 100dvh; height: 100dvh; } .crisis-form-panel > section { max-height: 100dvh !important; height: 100%; border-radius: 0 !important; } }
          @keyframes crisis-form-in { from { opacity: 0; transform: translateY(12px) scale(0.985); } to { opacity: 1; transform: none; } }
          .crisis-form-panel { animation: crisis-form-in 200ms cubic-bezier(0.22,1,0.36,1); }
          @media (prefers-reduced-motion: reduce) { .crisis-form-panel { animation: none; } }
        `}</style>
        <div aria-hidden onMouseDown={() => closeRef.current()} style={{ position: 'absolute', inset: 0, background: 'rgba(58,14,15,0.42)' }} />
        <div ref={panel} role="dialog" aria-modal="true" aria-label="Send a directive" tabIndex={-1} className="crisis-form-panel focus:outline-none" style={{ position: 'relative', boxShadow: '0 24px 60px rgba(58,14,15,0.35)', borderRadius: 22 }}>
          {children}
        </div>
      </div>
    </Portal>
  );
}
