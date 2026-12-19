// Small logo copies (Christian, 5 Dec 2026; a second size and listing logos, 17 Dec 2026): Supabase cached
// egress is over the plan, and conference logos are the biggest single load (55% of everything). A disc of
// 72 px or less draws a 128 px copy, a disc of 73 to 128 px (the Explore cards, 90 to 112 px) a 256 px copy,
// and a bigger disc the full logo. Each looks the same as the 512 px logo at a fraction of the bytes. This
// only changes which file the browser asks Supabase's CDN for: no server call, no database read, no image
// transformation.
//
// The naming rule: a logo at .../conference-assets/logos/<name>.webp or .../logos/<name>-s512.webp has its
// copies at .../logos/<name>-s128.webp and .../logos/<name>-s256.webp (made by the upload, by the chat for
// older logos). A listing logo at .../listing-images/<slug>/logo-<hash>.webp has both copies beside it too.
// PNG, JPG, listing banners and every other folder have no copy and are never rewritten. A missing copy
// falls back to the full logo in LogoDisc (src/components/LogoDisc.tsx).

import { OWN_STORAGE_HOST } from '@/lib/listingImage';

/** A disc of this many px or less draws the 128 px copy (sharp on 2x screens). */
export const SMALL_LOGO_MAX_DISC = 72;
/** A disc above SMALL_LOGO_MAX_DISC and up to this many px draws the 256 px copy; a bigger one keeps the full logo. */
export const MEDIUM_LOGO_MAX_DISC = 128;

export type SmallLogoSize = 128 | 256;

const LOGO_PATH_PREFIX = '/storage/v1/object/public/conference-assets/logos/';
const LISTING_PATH_PREFIX = '/storage/v1/object/public/listing-images/';

function smallName(name: string, size: SmallLogoSize): string | null {
  if (!name || name.includes('/') || !name.endsWith('.webp')) return null;
  const stem = name.slice(0, -'.webp'.length).replace(/-s512$/, '');
  if (!stem || stem.endsWith('-s128') || stem.endsWith('-s256')) return null;
  return `${stem}-s${size}.webp`;
}

/** The copy's URL (128 px unless a size is given) for one of our own WebP logos, else null. Query string and hash are dropped. */
export function smallLogoUrl(url: string | null | undefined, size: SmallLogoSize = 128): string | null {
  if (!url) return null;
  const bare = url.split(/[?#]/)[0];
  const m = /^https:\/\/([^/]+)(\/.*)$/.exec(bare);
  if (!m || m[1] !== OWN_STORAGE_HOST) return null;
  const path = m[2];
  // A conference logo: conference-assets/logos/<name>.webp
  const at = path.indexOf(LOGO_PATH_PREFIX);
  if (at >= 0) {
    const small = smallName(path.slice(at + LOGO_PATH_PREFIX.length), size);
    return small ? `https://${OWN_STORAGE_HOST}${path.slice(0, at)}${LOGO_PATH_PREFIX}${small}` : null;
  }
  // A listing logo: listing-images/<slug>/logo-<hash>.webp (banners there are never rewritten).
  const lat = path.indexOf(LISTING_PATH_PREFIX);
  if (lat >= 0) {
    const rest = path.slice(lat + LISTING_PATH_PREFIX.length);
    const cut = rest.indexOf('/');
    if (cut <= 0) return null;
    const slug = rest.slice(0, cut);
    const name = rest.slice(cut + 1);
    if (!name.startsWith('logo-')) return null;
    const small = smallName(name, size);
    return small ? `https://${OWN_STORAGE_HOST}${path.slice(0, lat)}${LISTING_PATH_PREFIX}${slug}/${small}` : null;
  }
  return null;
}

/** The URL a disc of `discPx` should draw: the 128 px copy up to 72 px, the 256 px copy up to 128 px, else `url`. */
export function logoSrcForDisc(url: string | null | undefined, discPx: number): string | null | undefined {
  if (discPx <= MEDIUM_LOGO_MAX_DISC) {
    const small = smallLogoUrl(url, discPx <= SMALL_LOGO_MAX_DISC ? 128 : 256);
    if (small) return small;
  }
  return url;
}

/** The same rule for a path inside the conference-assets bucket: logos/<name>.webp or logos/<name>-s512.webp -> logos/<name>-s128.webp or -s256.webp. */
export function smallLogoPath(path: string, size: SmallLogoSize = 128): string | null {
  if (!path.startsWith('logos/')) return null;
  const small = smallName(path.slice('logos/'.length), size);
  return small ? `logos/${small}` : null;
}
