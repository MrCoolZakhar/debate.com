'use client';
// /crisis?next=<crisis path> (a crisis's "Use a personal code") and /crisis?code=<CODE> open the personal code card over the page.
// The old "your crises" strip is gone from /crisis (owner, 15 Dec 2026); people reach their crises from their links and emails.

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CodeEntry } from './YourCrises';

export default function CodeFromLink() {
  const search = useSearchParams();
  const next = search?.get('next') ?? null;
  const code = (search?.get('code') ?? '').toUpperCase();
  const [open, setOpen] = useState(!!next || !!code);
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Enter with a personal code"
      style={{ position: 'fixed', inset: 0, zIndex: 80, display: 'grid', placeItems: 'center', padding: 16, background: 'rgba(20,8,8,0.55)', backdropFilter: 'blur(4px)' }}
      onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div style={{ width: '100%', maxWidth: 460 }}>
        <CodeEntry next={next} initialCode={code} onClose={() => setOpen(false)} />
      </div>
    </div>
  );
}
