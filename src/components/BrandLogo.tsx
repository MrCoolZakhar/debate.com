'use client';

// ── The logo ─────────────────────────────────────────────────────────────────
// ONE wordmark everywhere a header or footer logo appears (owner, 25 Sep 2026):
// `public/gavelling-logo.png`, the plain word "Gavelling". The "Gavelling
// Conferences" and "Gavelling Sessions app" lockups are retired. Two
// versions of the same artwork:
//
//   tone="ink"    as drawn (dark on cream / white)
//   tone="white"  over a photo or on forest: the light-letters file
//
// THE FILE HAS PADDING. It is a 1920 x 1080 canvas and the visible word is a
// 1679 x 416 box at (132, 340) inside it (measured with sharp, 25 Sep 2026).
// Drawn naively at 28px the word was 11px tall, a sliver in the corner. So
// `height` here means the height of the WORD: the image is scaled so the word
// is that tall and the transparent margins are cropped away with a clipping
// box, never by editing the image (the owner's asset stays as delivered).

import Link from '@/app/conferences/IntentLink';

// 25 Sep 2026 (owner, later the same day): the logo is the full lockup, gavel +
// wreath, GAVELLING, "The #1 MUN Ecosystem". Never type the word as text (CLAUDE.md §8).
// 17 Dec 2026 (Vercel bandwidth): the browser draws public/gavelling-logo-ecosystem.webp, the
// 1920 x 1080 owner's PNG with its empty margins cropped away (the crop starts at 80, 305 of the
// canvas) and shrunk to 720 px wide, 3x the biggest size it is drawn at. The PNG stays in
// public/ for anything outside the site that links it.

export const BRAND_LOGO_SRC = '/gavelling-logo-ecosystem.webp';

/** The image's frame and the visible word inside it, in the units of the original 1920 x 1080 PNG. */
const CANVAS = { w: 1690, h: 430 };
const WORD = { x: 8, y: 13, w: 1660, h: 409 };
/** Callers pass the height the plain word used to have. The lockup is two lines
 *  plus the gavel, so it is drawn this much taller to keep GAVELLING about as big. */
const LOCKUP_SCALE = 1.25; // was 1.75: the owner found it "way too big" (25 Sep 2026)

// Over a photo or on forest the same lockup with light letters (Peter, 22 Dec 2026, "logo A"):
// its own file, cropped to the artwork, never a box or a filter. Everywhere else the original.
const LIGHT_LOGO = { src: '/gavelling-logo-ecosystem-light.webp', w: 720, h: 179 };

export function BrandLogo({
  height = 32,
  tone = 'ink',
  href = '/',
  className,
  style,
  priority = false,
}: {
  /** Height of the visible WORD, in px. */
  height?: number;
  tone?: 'ink' | 'white' | 'gold';
  /** null renders the plain image with no link (inside another link, say). */
  href?: string | null;
  className?: string;
  style?: React.CSSProperties;
  /** The header logo: fetch it first, no lazy loading. */
  priority?: boolean;
}) {
  const boxH = Math.round(height * LOCKUP_SCALE);
  const light = tone !== 'ink';
  const scale = boxH / WORD.h;
  const boxW = Math.round(WORD.w * scale);
  const img = (
    <span
      className={className}
      style={{
        display: 'inline-block',
        position: 'relative',
        overflow: 'hidden',
        width: boxW,
        height: boxH,
        flexShrink: 0,
        ...style,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={light ? LIGHT_LOGO.src : BRAND_LOGO_SRC}
        alt="Gavelling"
        width={light ? boxW : Math.round(CANVAS.w * scale)}
        height={light ? boxH : Math.round(CANVAS.h * scale)}
        decoding="async"
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        draggable={false}
        style={{
          position: 'absolute',
          left: light ? 0 : -Math.round(WORD.x * scale),
          top: light ? 0 : -Math.round(WORD.y * scale),
          width: light ? boxW : Math.round(CANVAS.w * scale),
          height: light ? boxH : Math.round(CANVAS.h * scale),
          objectFit: 'contain',
          maxWidth: 'none',
          display: 'block',
        }}
      />
    </span>
  );
  if (href === null) return img;
  return (
    <Link href={href} aria-label="Gavelling home" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] focus-visible:ring-offset-2 rounded-md">
      {img}
    </Link>
  );
}

export default BrandLogo;
