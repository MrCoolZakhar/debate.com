// Small logo copies (Christian, 5 Dec 2026): Supabase cached egress is over the plan, and conference logos
// are the biggest single load (about 42 per homepage visit). Most are drawn in discs of 34 to 72 px, where a
// 128 px copy looks the same as the 512 px logo at a fraction of the bytes. This only changes which file the
// browser asks Supabase's CDN for: no server call, no database read, no image transformation.
//
// The naming rule: a logo at .../conference-assets/logos/<name>.webp or .../logos/<name>-s512.webp has its
// small copy at .../logos/<name>-s128.webp (made by the upload since 5 Dec 2026, by the chat for older logos).
// PNG, JPG and every other folder have no small copy and are never rewritten. A missing small copy falls back
// to the full logo in LogoDisc (src/components/LogoDisc.tsx).

import { OWN_STORAGE_HOST } from '@/lib/listingImage';

/** A disc of this many px or less draws the 128 px copy (sharp on 2x screens); a bigger one keeps the full logo. */
export const SMALL_LOGO_MAX_DISC = 72;

const LOGO_PATH_PREFIX = '/storage/v1/object/public/conference-assets/logos/';

function smallName(name: string): string | null {
  if (!name || name.includes('/') || !name.endsWith('.webp')) return null;
  const stem = name.slice(0, -'.webp'.length).replace(/-s512$/, '');
  if (!stem || stem.endsWith('-s128')) return null;
  return `${stem}-s128.webp`;
}

/** The small copy's URL for one of our own WebP logos, else null. Query string and hash are dropped. */
export function smallLogoUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const bare = url.split(/[?#]/)[0];
  const m = /^https:\/\/([^/]+)(\/.*)$/.exec(bare);
  if (!m || m[1] !== OWN_STORAGE_HOST) return null;
  const at = m[2].indexOf(LOGO_PATH_PREFIX);
  if (at < 0) return null;
  const small = smallName(m[2].slice(at + LOGO_PATH_PREFIX.length));
  return small ? `https://${OWN_STORAGE_HOST}${m[2].slice(0, at)}${LOGO_PATH_PREFIX}${small}` : null;
}

/** The URL a disc of `discPx` should draw: the small copy for a small disc when there is one, else `url`. */
export function logoSrcForDisc(url: string | null | undefined, discPx: number): string | null | undefined {
  if (discPx <= SMALL_LOGO_MAX_DISC) {
    const small = smallLogoUrl(url);
    if (small) return small;
  }
  return url;
}

/** The same rule for a path inside the bucket: logos/<name>.webp or logos/<name>-s512.webp -> logos/<name>-s128.webp. */
export function smallLogoPath(path: string): string | null {
  if (!path.startsWith('logos/')) return null;
  const small = smallName(path.slice('logos/'.length));
  return small ? `logos/${small}` : null;
}
