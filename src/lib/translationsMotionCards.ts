// Keys for motion cards in MotionsModal (Oct 2026, the TY7ZZ3 / Asia WorldMUN fixes), kept in their own
// file so several changes can land without colliding in translations.ts. Spread into
// each locale there; every key must exist in all four locales.
// Read by src/components/motions/MotionCard.tsx (one card format for every motion type).
// English only: every page of the site loads this file. es, fr, ar and pt are in translationsMotionCardsOther.ts (Vercel cost, 29 Dec 2026).
export const motionCardsTranslations = {
  en: {
    motion_card_total: 'Total',
    motion_card_per_speaker: 'Per speaker',
    motion_card_speakers: 'Speakers',
    motion_card_order: 'Order',
    motion_card_topic: 'Topic',
    motion_card_raised_by: 'Raised by',
    motion_card_no_proposer: 'No proposer',
    motion_card_chair: 'Chair',
    motion_card_rank: 'Rank {n}',
    motion_card_last_short: 'The last speaker gets {n}s',
  },
};
