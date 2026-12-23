// Colours, the conference shape and small helpers for the homepage (`/`, drawn by
// VariantStagefront.tsx). Why it looks as it does: docs/design/landing-research.md §4.

import type { DelegatePrice } from '@/lib/publicFees';

export const FOREST = '#1B3828';
export const IVORY = '#EDE7D8';
export const CREAM = '#FAF8F3';
export const GOLD = '#B6871F';
export const PALE_GOLD = '#EED98A';
export const SANS = "var(--font-brand), sans-serif";

// ── Data types ───────────────────────────────────────────────────────────────

export interface LabConference {
  id: string;
  slug: string;
  full_name: string;
  acronym: string;
  city: string;
  country: string;
  start_date: string;
  end_date: string;
  fee_amount: number;
  fee_currency: string;
  /** The public delegate price (publicFees.displayDelegatePrice); TBD when absent. */
  delegate_price?: DelegatePrice;
  expected_delegates: number;
  logo_url: string | null;
  banner_url: string | null;
  is_verified?: boolean;
  dates_tbd?: boolean;
  format?: string;
  /** Delegate application window (listedConferences.ts), for the near-you row. */
  window?: 'open' | 'not_open' | 'closed' | 'disabled';
  /** 'gavelling' = a Gavelling listing (src/lib/listings.ts). */
  listed_by?: string | null;
  listing_meta?: unknown;
}

/** True once the last day has passed. With no last day, the first day counts as the last; with no dates, never. */
export function isConcluded(c: LabConference): boolean {
  const last = c.end_date || c.start_date;
  if (!last) return false;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return new Date(last + 'T00:00:00').getTime() < now.getTime();
}

// A forest gradient per conference, for one with no banner.
const CARD_GRADIENTS: [string, string][] = [
  ['#16301F', '#2A5A3C'], ['#1B3828', '#27573A'], ['#122718', '#1B3828'], ['#1E4029', '#356744'],
];

export function gradientFor(acronym: string): [string, string] {
  let h = 0;
  for (let i = 0; i < acronym.length; i++) h = (h * 31 + acronym.charCodeAt(i)) >>> 0;
  return CARD_GRADIENTS[h % CARD_GRADIENTS.length];
}
