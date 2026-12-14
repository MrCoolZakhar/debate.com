'use client';
// Gavelling Crisis: the title of a set-up page (Characters, Staff, Settings). The title alone, no small capitals line above it
// (review round 1, rule 1), with the page's actions on the right.

import type { ReactNode } from 'react';
import { CK } from '../../crisisKit';

export default function PageTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between flex-wrap" style={{ gap: '8px 16px', margin: '4px 0 12px' }}>
      <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{title}</h1>
      {right}
    </div>
  );
}
