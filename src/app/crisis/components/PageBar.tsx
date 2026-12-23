'use client';
// Gavelling Crisis: the page's name is in the top bar and nowhere else (Peter, 23 Dec 2026). PageActions puts a page's own buttons
// up there too; where the bar has no room for them (narrow windows, a test view) they are a row at the top of the page.

import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** The empty place in the top bar, or null while the bar has no room. Set by the crisis layout. */
export const BarSlotContext = createContext<HTMLElement | null>(null);

/** True while a page's buttons sit in the top bar, so the page has that much more height. */
export function useActionsInBar(): boolean {
  return useContext(BarSlotContext) !== null;
}

export default function PageActions({ children }: { children: ReactNode }) {
  const slot = useContext(BarSlotContext);
  if (!children) return null;
  if (slot) return createPortal(children, slot);
  return <div className="flex items-center flex-wrap" style={{ gap: 8, margin: '0 0 12px', flex: 'none' }}>{children}</div>;
}
