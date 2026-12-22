'use client';
// Gavelling Crisis: the strip shown on every page while this TAB is trying the crisis as someone else ("Try it as").
// The test token lasts 2 hours and lives in this tab only (src/lib/crisis/client.ts), so the person being tried is never
// signed out and the director's other tabs are untouched. Mount once, inside the crisis layout's provider, above the page.

import { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { isViewingAs } from '@/lib/crisis/client';
import { ROLE_LABEL } from '@/lib/crisis/types';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { CK } from '../../crisisKit';

export default function ViewingAsBanner() {
  const { ref, role, displayName } = useCrisis();
  // sessionStorage is read after mount so the server and the first client render agree.
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setOn(isViewingAs(ref.conf, ref.crisis)), 0);
    return () => window.clearTimeout(t);
  }, [ref.conf, ref.crisis]);
  if (!on) return null;
  // A small rounded pill floating at the very top of the window (owner, 3 Dec 2026): it never pushes the page down, the sidebar
  // (z 25) passes over it, and "Back to my account" stays in the top bar.
  // On a phone the top bar has no room for it, so it is the first line of the page there.
  return (
    <div role="status" className="inline-flex items-center max-md:!static max-md:!flex max-md:!transform-none max-md:w-fit max-md:mx-auto max-md:mb-2"
      style={{ position: 'fixed', top: 'calc(3px + env(safe-area-inset-top, 0px))', left: '50%', transform: 'translateX(-50%)', zIndex: 24, pointerEvents: 'none',
        gap: 6, padding: '3px 11px 3px 9px', borderRadius: 999, background: CK.redGrad, color: '#FFE8D6', fontFamily: CK.font, fontSize: 11.5, fontWeight: 700,
        lineHeight: 1.3, whiteSpace: 'nowrap', maxWidth: 'calc(100vw - 24px)', boxShadow: '0 3px 10px rgba(58,14,15,0.25)' }}>
      <Eye size={13} strokeWidth={1.6} aria-hidden style={{ flex: 'none' }} />
      <span>Test view · {displayName || ROLE_LABEL[role]}{displayName ? `, ${ROLE_LABEL[role]}` : ''}</span>
    </div>
  );
}
