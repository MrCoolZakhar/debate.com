'use client';

// Today's booked Spotlights as a row of Explore's own cards, for the pages that list conferences
// (src/lib/runningSpotlights.ts). Nothing running, nothing drawn.

import { useEffect } from 'react';
import ExploreCard, { EXPLORE_CARD_CSS } from '@/app/conferences/explore/ExploreCard';
import { recordSpotlightClick, recordSpotlightView } from '@/lib/spotlight';
import type { SpotlitConference } from '@/lib/runningSpotlights';

const CSS = `
.sp-shelf h2 { margin: 0 0 14px; font: 800 24px/1.15 var(--font-brand), sans-serif; letter-spacing: -0.02em; color: #1C1410; }
.sp-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 420px)); gap: 16px; }
@media (max-width: 639px) { .sp-row { grid-template-columns: minmax(0, 1fr); gap: 10px; } }
`;

export default function SpotlightShelf({ conferences, title = 'In the Spotlight', style }: {
  conferences: SpotlitConference[]; title?: string; style?: React.CSSProperties;
}) {
  useEffect(() => { for (const c of conferences) recordSpotlightView(c.booking_id); }, [conferences]);
  if (conferences.length === 0) return null;
  return (
    <section className="sp-shelf" aria-label={title} style={style}>
      <style>{EXPLORE_CARD_CSS + CSS}</style>
      <h2>{title}</h2>
      <div className="sp-row">
        {conferences.map((c) => (
          <ExploreCard
            key={c.id} spotlight open={c.window === 'open'}
            conf={{ ...c, format: c.format ?? '', student_level: '', is_public: true, organizer_id: null }}
            onOpen={() => { recordSpotlightClick(c.booking_id); }}
          />
        ))}
      </div>
    </section>
  );
}
