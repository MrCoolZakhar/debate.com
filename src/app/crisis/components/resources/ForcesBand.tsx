'use client';
// Gavelling Crisis: a cabinet's forces in one band at the bottom of its card. A resource that counts ships, aircraft, troops or missiles
// stands here with what the map shows beside it; a kind of unit that is only on the map shows up by itself (Peter, 22 Dec 2026).

import type { ReactNode } from 'react';
import { Map as MapIcon } from 'lucide-react';
import { HoverHint } from '@/components/HoverHint';
import { fmt } from './ResourceTile';
import { CK, resourceIcon } from '../../crisisKit';

/** "3 on the map", beside a number somebody keeps. */
export function OnMap({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center" style={{ gap: 4, fontSize: 12, fontWeight: 600, color: CK.inkSoft, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
      <MapIcon size={13} strokeWidth={1.5} aria-hidden style={{ color: CK.red }} />{fmt(n)} on the map
    </span>
  );
}

/** A kind of unit that only the map counts. */
export function MapForce({ label, n }: { label: string; n: number }) {
  return (
    <div className="res-force">
      <HoverHint text="The map counts these. Change the map and the number follows.">
        <span className="inline-flex items-center" style={{ gap: 6, minHeight: 26, marginBottom: 1 }}>
          <b style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.1, color: CK.ink, fontVariantNumeric: 'tabular-nums' }}>{fmt(n)}</b>
          <MapIcon size={14} strokeWidth={1.5} role="img" aria-label="From the map" style={{ color: CK.red }} />
        </span>
      </HoverHint>
      <span className="flex items-center" style={{ gap: 8, fontSize: 13, fontWeight: 700, color: CK.ink }}>
        <span aria-hidden style={{ color: CK.red, lineHeight: 0, flex: 'none' }}>{resourceIcon(label, 17)}</span>{label}
      </span>
    </div>
  );
}

export default function ForcesBand({ color, children }: { color: string; children: ReactNode }) {
  return (
    <section aria-label="Forces" className="res-forces" style={{ background: `color-mix(in oklab, ${color} 9%, ${CK.card})` }}>
      <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: CK.ink }}>Forces</h3>
      <div className="res-forces-row">{children}</div>
    </section>
  );
}
