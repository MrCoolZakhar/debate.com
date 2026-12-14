'use client';
// What a crisis costs an organiser: the normal price crossed out, then what it costs now.
// `was` and `now` come from crisisPriceLines() (src/lib/crisis/price.ts), which reads useCrisisPrice().

import { CK } from '../crisisKit';

export default function PriceNote({ was, now }: { was: string; now: string }) {
  // Once the free period is over both lines are the same price: show it once, not crossed out.
  if (was === now) return <p style={{ margin: 0, fontFamily: CK.font, fontSize: 14.5, color: CK.ink, fontWeight: 800, overflowWrap: 'anywhere' }}>{now}</p>;
  return (
    <p style={{ margin: 0, fontFamily: CK.font, fontSize: 14.5, lineHeight: 1.45, color: CK.inkSoft, overflowWrap: 'anywhere' }}>
      <s style={{ color: CK.muted }}>{was}</s>
      <br />
      <b style={{ color: CK.ink, fontWeight: 800 }}>{now}</b>
    </p>
  );
}
