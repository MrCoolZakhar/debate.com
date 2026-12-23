'use client';

// ── ONE FACE FOR A PERSON (Peter, 23 Dec 2026) ───────────────────────────────
// Their photo in a circle, or the first letter of their name on their own colour. The colour
// comes from the name, so somebody without a photo looks the same on every page. `country`
// adds the round flag on the lower edge: pass it where the country matters and is not already
// drawn beside the name (applications above all). Never write another avatar: import this one.
// A link to the person's CV is the caller's (`ProfileLink`), never this component's.

import { useState, type CSSProperties } from 'react';
import { CircleFlag } from '@/components/CircleFlag';

/** White reads on each of these at every size (at least 4.5 to 1). */
const COLOURS = ['#B04A34', '#3B6A96', '#2C6E4E', '#7E5296', '#8F5E17', '#46627A', '#A03F63', '#56662B'];

/** The person's own colour: the same name gives the same colour on every page. */
export function personColour(name: string): string {
  const key = name.trim().toLowerCase();
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return COLOURS[h % COLOURS.length];
}

export function personLetter(name: string): string {
  return (Array.from(name.trim())[0] ?? '?').toUpperCase();
}

export default function PersonFace({ name, url, size = 40, country, className = '', style }: {
  name: string | null | undefined;
  url: string | null | undefined;
  size?: number;
  /** Country name or two-letter code: draws the flag on the edge. */
  country?: string | null;
  className?: string;
  /** For a ring or a shadow. It lands on the circle, not on the flag. */
  style?: CSSProperties;
}) {
  // Remember which address failed, so a new photo gets a fresh chance.
  const [failed, setFailed] = useState<string | null>(null);
  const who = name ?? '';
  const flag = Math.max(14, Math.round(size * 0.4));
  const face = url && failed !== url ? (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={url}
      alt=""
      draggable={false}
      onError={() => setFailed(url)}
      // A server-rendered <img> can fail before React attaches onError.
      ref={(n) => { if (n && n.complete && n.naturalWidth === 0) setFailed(url); }}
      className="block rounded-full object-cover"
      style={{ width: size, height: size, outline: '1px solid rgba(28,20,16,0.08)', outlineOffset: -1, ...style }}
    />
  ) : (
    <span
      className="flex items-center justify-center rounded-full select-none"
      style={{
        width: size, height: size, background: personColour(who), color: '#FFFFFF',
        fontFamily: 'var(--font-brand), sans-serif', fontWeight: 800, fontSize: Math.round(size * 0.42), lineHeight: 1, ...style,
      }}
    >
      {personLetter(who)}
    </span>
  );
  return (
    <span aria-hidden className={`relative inline-block flex-shrink-0 ${className}`} style={{ width: size, height: size }}>
      {face}
      {country && (
        <span className="absolute rounded-full" style={{ insetInlineEnd: -Math.round(flag * 0.18), bottom: -Math.round(flag * 0.1), boxShadow: '0 0 0 2px #FFFFFF' }}>
          <CircleFlag {...(/^[A-Za-z]{2}$/.test(country) ? { code: country } : { country })} size={flag} decorative />
        </span>
      )}
    </span>
  );
}
