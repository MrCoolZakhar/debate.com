'use client';

// Words and icons for the marketing order (prompt 52): titles and lines of each item, built from the
// catalogue, and the icon per kind (Lucide at strokeWidth 1.5, the Instagram glyph the Store already uses).

import { Mail, Package, Star } from 'lucide-react';
import type { EmailOffer, MarketingBundle, SocialOffer } from '@/lib/marketing';
import type { OrderKind } from '@/lib/marketingOrder';
import { CONTINENT_LABELS, type BundleDef, type Placement } from '../storeApi';

export const PLACEMENT_NAME: Record<Placement, string> = { banner: 'Banner', homepage: 'Homepage', explore: 'Explore', region: 'Region', country: 'Country' };

/** Instagram's glyph in the fine-line style (lucide-react has none). */
export function InstagramGlyph({ size = 20, strokeWidth = 1.5 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function KindIcon({ kind, size = 20 }: { kind: OrderKind; size?: number }) {
  if (kind === 'email') return <Mail size={size} strokeWidth={1.5} aria-hidden />;
  if (kind === 'spotlight') return <Star size={size} strokeWidth={1.5} aria-hidden />;
  if (kind === 'bundle') return <Package size={size} strokeWidth={1.5} aria-hidden />;
  return <InstagramGlyph size={size} />;
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** "a, b and c" */
export function andList(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export function emailTitle(o: EmailOffer): string {
  return o.scope === 'world' ? 'World email' : o.scope === 'country' ? 'Country email' : 'City email';
}

export function emailLine(o: EmailOffer): string {
  if (!o.available) return o.target ?? 'Not available for this conference';
  if (o.scope === 'world') return 'Every MUNer on our list';
  return `MUNers in ${o.target ?? (o.scope === 'city' ? 'your city' : 'your country')}`;
}

export function socialTitle(s: SocialOffer): string {
  return `Instagram ${s.label}`;
}

export function socialLine(s: SocialOffer): string {
  return `${cap(s.items_text)} on our Instagram`;
}

/** "Switzerland, 7 days" for Country and Region, else "7 days". */
export function spotlightLine(p: Placement, days: number, country: string | null, continent: string | null): string {
  const d = `${days} ${days === 1 ? 'day' : 'days'}`;
  if (p === 'country' && country?.trim()) return `${country.trim()}, ${d}`;
  if (p === 'region' && continent) return `${CONTINENT_LABELS[continent] ?? continent}, ${d}`;
  return d;
}

/** What a bundle holds, in words: "28 days of spotlights, an email to the whole world and 1 post". */
export function bundleLine(b: BundleDef): string {
  const days = b.items.reduce((n, it) => n + it.days, 0);
  return cap(andList([
    ...(days > 0 ? [`${days} days of spotlights`] : []),
    ...(b.emailScope === 'world' ? ['an email to the whole world'] : b.emailScope === 'country' ? ['an email to your country'] : []),
    ...(b.socialText ? [b.socialText] : []),
    ...(b.unlimitedEmail ? ['unlimited bulk email'] : []),
  ]));
}

/** A catalogue bundle has an email or Instagram part to set up later. */
export function bundleHasExtras(b: MarketingBundle | undefined): boolean {
  return !!b && (!!b.email_scope || !!b.social);
}
