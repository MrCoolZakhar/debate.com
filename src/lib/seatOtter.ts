// The four otter portraits a custom seat wears when it has no crest, no national flag and no
// party colour (owner, 29 Nov 2026): a crisis character, an observer organisation, any name
// that is not a country. Each is a 256 px square WebP in public/seats/, drawn in the round
// seat disc (SeatCircleFlag). The same name always gets the same otter, on every device and
// every surface, because the pick is a plain hash of the normalised name.

export const SEAT_OTTERS = [
  '/seats/otter-gavel.webp',
  '/seats/otter-placard.webp',
  '/seats/otter-papers.webp',
  '/seats/otter-hand.webp',
] as const;

/** The otter for a seat name: stable per name (case, accents and spaces ignored). */
export function seatOtterUrl(name: string): string {
  const key = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return SEAT_OTTERS[h % SEAT_OTTERS.length];
}
