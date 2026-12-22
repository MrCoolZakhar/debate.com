// Shared conference asset upload — banners and logos both land in the public
// 'conference-assets' bucket under their own folder, mirroring the recipe in
// manage/[slug]/settings (handleBannerUpload / handleLogoUpload).
// 'seat-logos' and 'group-logos' are the per-seat crests and the seat-group
// crests of custom (parliamentary) committees, see src/lib/slotGroups.ts.
// 'committee-emblems' is a committee's own mark (23 Sep 2026: the committee
// editor used to upload it by hand, and the creation wizard needs the same
// path). All three are treated exactly like logos: small, transparency
// preserved. Every upload is shrunk to WebP first (src/lib/shrinkImage.ts) and
// cached for a year: the file name is unique per upload.

import type { SupabaseClient } from '@supabase/supabase-js';
import { friendlyError } from '@/lib/friendlyError';
import { MAX_BYTES, MAX_SIDE, ONE_YEAR_CACHE, TOO_BIG_MESSAGE, shrinkImage } from '@/lib/shrinkImage';
import { smallLogoPath } from '@/lib/logoSize';

export type ConferenceAssetFolder = 'banners' | 'logos' | 'seat-logos' | 'group-logos' | 'committee-emblems';

export type UploadConferenceAssetResult =
  | { url: string; error?: undefined }
  | { url?: undefined; error: string };

const MAX_INPUT_BYTES = 5 * 1024 * 1024;

// Display caps (src/lib/shrinkImage.ts, owner 19 Nov 2026): banners render
// full-width hero art, everything else inside a small disc. Each folder has its
// size in pixels and its file size limit.
const LOGO_CAP = { maxSide: MAX_SIDE.logo, maxBytes: MAX_BYTES.logo };
const CAP: Record<ConferenceAssetFolder, { maxSide: number; maxBytes: number }> = {
  banners: { maxSide: MAX_SIDE.banner, maxBytes: MAX_BYTES.banner },
  logos: LOGO_CAP, 'seat-logos': LOGO_CAP, 'group-logos': LOGO_CAP, 'committee-emblems': LOGO_CAP,
};

// Never forced into another type: an SVG always stays as it is, and a GIF stays
// moving while it is within the folder's limit (over it, shrinkImage makes it a
// still picture).
const PASSTHROUGH = new Set(['image/svg+xml', 'image/gif']);

// The types the 'conference-assets' bucket accepts (its allowed MIME list, 5 MB).
// Any other image the browser can decode (AVIF, BMP, TIFF, HEIC in Safari...) is
// always re-encoded to one of these; one it cannot decode is never uploaded.
const ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

/** "HEIC" from photo.heic, else from image/heic: the type named in the refusal. */
function imageTypeWord(file: File): string {
  const ext = file.name.includes('.') ? file.name.split('.').pop() ?? '' : '';
  if (ext && /^[a-z0-9]{2,5}$/i.test(ext)) return ext.toUpperCase();
  const sub = file.type.startsWith('image/') ? file.type.slice(6) : '';
  return (sub.replace(/^x-/, '').split(/[+;]/)[0] || 'unknown').toUpperCase();
}

function unusableType(file: File): string {
  return `This image type (${imageTypeWord(file)}) can't be used here. Upload a JPG, PNG, WebP or GIF instead.`;
}

/**
 * Shrink an image File before upload through shrinkImage (WebP, longer side
 * at most the folder's cap, never enlarged; the original when that is not
 * smaller). A type the bucket does not take (not in ACCEPTED) is always
 * re-encoded, even when larger, and answers `error` when it cannot be decoded
 * at all (never uploaded as is). One still over the folder's file size limit
 * answers `error` too. An SVG goes up untouched, and so does a GIF within the
 * limit; a bigger GIF becomes a still picture.
 */
async function compressImageFile(
  file: File,
  folder: ConferenceAssetFolder,
): Promise<{ file: Blob; ext: string; contentType: string; error?: string }> {
  const mustConvert = !ACCEPTED.has(file.type) && !PASSTHROUGH.has(file.type);
  const shrunk = await shrinkImage(file, { ...CAP[folder], always: mustConvert });
  if (mustConvert && !ACCEPTED.has(shrunk.contentType)) {
    return { file, ext: shrunk.ext, contentType: file.type, error: unusableType(file) };
  }
  return { file: shrunk.blob, ext: shrunk.ext, contentType: shrunk.contentType, error: shrunk.tooBig ? TOO_BIG_MESSAGE : undefined };
}

/**
 * Saves a logo's 128 px and 256 px WebP copies beside it (logos/<name>-s128.webp and -s256.webp,
 * src/lib/logoSize.ts), each made in the browser from the original file. Best effort: only for a WebP
 * logo, only when the browser can encode WebP; one copy failing never stops the other, and any failure
 * is swallowed (LogoDisc then falls back to the full logo).
 */
export async function uploadSmallLogoCopy(supabase: SupabaseClient, file: File, path: string, contentType: string): Promise<void> {
  if (contentType !== 'image/webp') return;
  for (const size of [128, 256] as const) {
    try {
      const small = smallLogoPath(path, size);
      if (!small) continue;
      const shrunk = await shrinkImage(file, { maxSide: size });
      if (shrunk.contentType !== 'image/webp') continue;
      await supabase.storage
        .from('conference-assets')
        .upload(small, shrunk.blob, { contentType: 'image/webp', upsert: true, cacheControl: ONE_YEAR_CACHE });
    } catch {
      /* best effort: the full logo still shows */
    }
  }
}

export async function uploadConferenceAsset(
  supabase: SupabaseClient,
  folder: ConferenceAssetFolder,
  conferenceId: string,
  file: File,
): Promise<UploadConferenceAssetResult> {
  if (file.size > MAX_INPUT_BYTES) {
    return { error: 'This image is larger than 5 MB. Upload a smaller one.' };
  }
  if (!file.type.startsWith('image/')) {
    return { error: 'Only image files are accepted.' };
  }
  // Shrink oversized art on the client before it ever leaves the browser.
  const { file: outFile, ext, contentType, error: convertError } = await compressImageFile(file, folder);
  if (convertError) return { error: convertError };
  const path = `${folder}/${conferenceId}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from('conference-assets')
    .upload(path, outFile, { contentType, upsert: true, cacheControl: ONE_YEAR_CACHE });
  if (error) {
    return { error: friendlyError(error, "Couldn't upload the image. Please try a different one.") };
  }
  if (folder === 'logos') await uploadSmallLogoCopy(supabase, file, path, contentType);
  const { data } = supabase.storage.from('conference-assets').getPublicUrl(path);
  return { url: data.publicUrl };
}
