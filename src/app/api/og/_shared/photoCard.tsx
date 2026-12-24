/**
 * The share card with the conference's photo (Peter, 23 Dec 2026): the photo across the top, the
 * logo on its lower edge, the words under it on white. One drawing for a conference and for a
 * job listing, so a shared link of either reads as the same family.
 *
 * Everything that must be read sits in the middle 630 px: WhatsApp's chat list and Linktree crop
 * the card to a square. Nothing is ever laid over the photo, so an organiser's own poster stays
 * as they drew it and our words never depend on how light it is.
 *
 * Satori cannot measure text: `units` estimates a line's width and the sizes follow from it, so a
 * long name gets smaller or takes two lines and is never cut.
 */
/* eslint-disable @next/next/no-img-element -- satori input, never mounted in a browser (see card.tsx). */
import { CARD_HEIGHT, CARD_WIDTH, INK, MARK_DATA_URI } from './card';
import { FONT_FAMILY } from './fonts';
import type { LoadedLogo } from './remoteImage';

const SAFE = 610;
const DISC = 176;
const DISC_BELOW = 76;
const SOFT = '#5C5248';

/** The tallest photo area; `loadBannerDataUri` is asked for this size. */
export const PHOTO_HEIGHT = 350;
const PHOTO_HEIGHT_SHORT = 312;

/** A line's width in ems, for Inter's bold weights. */
function units(text: string): number {
  let w = 0;
  for (const ch of text) {
    if (ch === ' ') w += 0.27;
    else if (/[.,:;'’|!iIlj()-]/.test(ch)) w += 0.33;
    else if (/[MWmw@&%]/.test(ch)) w += 0.9;
    else if (/[\p{Lu}\d–]/u.test(ch)) w += 0.69;
    else w += 0.58;
  }
  return Math.max(w, 1);
}

function titleFit(title: string): { size: number; width: number; twoLines: boolean } {
  const u = units(title);
  const one = Math.min(84, Math.floor(SAFE / u));
  if (one >= 48) return { size: one, width: CARD_WIDTH, twoLines: false };
  // Two lines in the square; only a very long name spreads past it.
  const two = Math.min(56, Math.floor((SAFE * 1.7) / u));
  return two >= 34 ? { size: two, width: SAFE + 20, twoLines: true } : { size: 40, width: 1080, twoLines: true };
}

/** What the disc says when there is no logo: a short acronym whole, else three letters. */
export function cardLetters(acronym: string | null | undefined, name: string | null | undefined): string {
  const a = (acronym ?? '').trim().replace(/\s*'?(19|20)?\d{2}$/, '').trim();
  if (a) return (a.length <= 6 ? a : a.slice(0, 3)).toUpperCase();
  return (name ?? '').split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 3).toUpperCase();
}

export interface PhotoCardLine {
  text: string;
  /** PNG data URI, drawn before the text. */
  flag?: string | null;
  strong?: boolean;
}

export function PhotoCard({ photo, logo, letters, title, lines }: {
  /** The banner as a data URI, or null: a warm plain field takes its place. */
  photo: string | null;
  logo: LoadedLogo | null;
  letters: string;
  title: string;
  /** Up to two lines under the title. */
  lines: PhotoCardLine[];
}) {
  const fit = titleFit(title);
  const top = fit.twoLines ? PHOTO_HEIGHT_SHORT : PHOTO_HEIGHT;
  const art = logo?.square ? DISC : Math.round(DISC * 0.68);
  return (
    <div style={{ position: 'relative', display: 'flex', width: CARD_WIDTH, height: CARD_HEIGHT, backgroundColor: '#FFFFFF', fontFamily: FONT_FAMILY }}>
      <div
        style={{
          position: 'absolute', top: 0, left: 0, width: CARD_WIDTH, height: top, display: 'flex', overflow: 'hidden',
          backgroundColor: '#E4D2A2', backgroundImage: 'linear-gradient(135deg, #F0E2BC 0%, #DCC384 100%)',
        }}
      >
        {photo ? <img src={photo} width={CARD_WIDTH} height={PHOTO_HEIGHT} style={{ position: 'absolute', left: 0, top: Math.round((top - PHOTO_HEIGHT) / 2) }} alt="" /> : null}
      </div>

      {MARK_DATA_URI ? (
        <div style={{ position: 'absolute', top: 24, right: 24, width: 64, height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: '#FFFFFF', boxShadow: '0 4px 14px rgba(28,20,16,0.28)' }}>
          <img src={MARK_DATA_URI} width={48} height={48} style={{ objectFit: 'contain' }} alt="" />
        </div>
      ) : null}

      <div
        style={{
          position: 'absolute', top, left: 0, width: CARD_WIDTH, height: CARD_HEIGHT - top,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          padding: `${DISC_BELOW + 4}px 40px 16px`,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', maxWidth: fit.width, color: INK, fontSize: fit.size, fontWeight: 800, letterSpacing: -fit.size * 0.02, lineHeight: 1.06, textAlign: 'center' }}>
          {title}
        </div>
        {lines.map((l, i) => {
          const size = Math.max(24, Math.min(35, Math.floor((SAFE - (l.flag ? 50 : 0)) / units(l.text))));
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', marginTop: i === 0 ? 8 : 3, color: l.strong ? INK : SOFT, fontSize: size, fontWeight: l.strong ? 700 : 500, lineHeight: 1.22 }}>
              {l.flag ? <img src={l.flag} width={38} height={38} style={{ objectFit: 'contain', marginRight: 12 }} alt="" /> : null}
              <div style={{ display: 'flex' }}>{l.text}</div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          position: 'absolute', top: top - (DISC - DISC_BELOW), left: (CARD_WIDTH - DISC) / 2 - 8, width: DISC + 16, height: DISC + 16, marginTop: -8,
          display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 999,
          // A near-white logo would vanish on white: it alone gets a dark disc.
          backgroundColor: logo?.plate === 'forest' ? INK : '#FFFFFF', border: '8px solid #FFFFFF',
          boxShadow: '0 8px 26px rgba(28,20,16,0.26)',
        }}
      >
        {logo ? (
          <div style={{ display: 'flex', width: art, height: art, borderRadius: logo.square ? 999 : 0, overflow: 'hidden' }}>
            <img src={logo.dataUri} width={art} height={art} style={{ objectFit: 'contain' }} alt="" />
          </div>
        ) : (
          <div style={{ display: 'flex', color: INK, fontSize: Math.min(64, Math.floor((DISC * 0.78) / units(letters || '?'))), fontWeight: 800, letterSpacing: -1 }}>{letters || '?'}</div>
        )}
      </div>
    </div>
  );
}
