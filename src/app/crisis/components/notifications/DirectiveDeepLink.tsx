'use client';
// Reads `?d=<directive id>` (set by a notification), tells the page which directive to open, then takes `d`
// out of the address so the next click on the same notice opens it again. Every page that opens a directive
// from a notice (delegate, chair, Director) uses this one component.

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';

/** The directive a notice opened on this page, while this page stays mounted (the URL no longer carries it). */
let linkedDirectiveId: string | null = null;
export const linkedDirective = () => linkedDirectiveId;

function Reader({ onId }: { onId: (id: string) => void }) {
  const id = useSearchParams()?.get('d') ?? null;
  useEffect(() => {
    if (!id) return;
    linkedDirectiveId = id;
    onId(id);
    const u = new URL(window.location.href);
    u.searchParams.delete('d');
    replaceUrlInPlace(u.toString());
  }, [id, onId]);
  useEffect(() => () => { linkedDirectiveId = null; }, []);
  return null;
}

export default function DirectiveDeepLink({ onId }: { onId: (id: string) => void }) {
  return <Suspense fallback={null}><Reader onId={onId} /></Suspense>;
}
