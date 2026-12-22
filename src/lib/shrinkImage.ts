// One shrink step before every image upload to the public conference-assets
// bucket (owner, 19 Nov 2026). Supabase's cached egress reached 219.5 of 250 GB:
// conference logos were 768 px PNGs of about 260 KB drawn at 40 to 120 px.
// Every upload now scales the longer side down to `maxSide` (never up) and is
// encoded as WebP at 0.86; where the browser cannot encode WebP (Safari answers
// a PNG), PNG when the image has a transparent pixel, else JPEG at 0.86. A
// result that is not smaller than the input is dropped and the input kept.
// Never throws: an image that cannot be decoded comes back unchanged, and the
// caller's own checks still apply.
//
// The file size limit (Christian, 22 Dec 2026): every upload also passes
// `maxBytes`. A result over it is tried again from the same picture at quality
// 0.78, then 0.7, then 20% smaller each time (never under 256 px on the longer
// side) until it fits; a PNG has no quality, so it only gets smaller. The input
// is kept only when it is not bigger than the best result and within the limit.
// `tooBig` says that what came back is still over the limit: the caller refuses
// it with TOO_BIG_MESSAGE and never uploads it.
//
// SVG is always returned as is (a canvas would rasterise it). A GIF within the
// limit is too, still moving; one over it becomes a still picture, encoded like
// any other image. Without `maxBytes` a GIF is always returned as is.
//
// Sizes (MAX_SIDE): logos, emblems, crests, avatars 512; banners 2000; email
// images 1200; photos 1600. Never link /storage/v1/render/image/: each origin
// image is a paid transformation.

export const MAX_SIDE = {
  logo: 512,
  avatar: 512,
  banner: 2000,
  email: 1200,
  photo: 1600,
} as const;

/** The most a saved image may weigh, by the same kinds as MAX_SIDE. */
export const MAX_BYTES = {
  logo: 120 * 1024,
  avatar: 80 * 1024,
  banner: 350 * 1024,
  email: 300 * 1024,
  photo: 300 * 1024,
} as const;

/** What a person sees when their picture is still over the limit. */
export const TOO_BIG_MESSAGE = 'This picture is too big to save. Try a smaller one, or a JPG.';

export type ShrinkResult = {
  blob: Blob;
  ext: string;
  contentType: string;
  /** The blob is still over maxBytes: do not upload it. */
  tooBig: boolean;
};

export type ShrinkOptions = {
  maxSide: number;
  /** The most the result may weigh (MAX_BYTES). */
  maxBytes?: number;
  /** Centre-crop to a square before scaling. */
  square?: boolean;
  /** 'legacy' never encodes WebP (email images: Outlook on Windows cannot show WebP). */
  format?: 'webp' | 'legacy';
  /** Re-encode even when the result is not smaller (a type the bucket does not take). */
  always?: boolean;
};

const QUALITY = 0.86;
/** The shortest longer side the size limit may shrink a picture to. */
const MIN_SIDE = 256;
const EXT: Record<string, string> = {
  'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg',
  'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/avif': 'avif', 'image/heic': 'heic',
};

function extOf(file: Blob): string {
  if (EXT[file.type]) return EXT[file.type];
  const name = (file as File).name ?? '';
  const fromName = name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  return fromName || 'png';
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement | null> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch { /* fall back to <img> */ }
  }
  if (typeof Image === 'undefined') return null;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('decode failed'));
      img.src = url;
    });
    return img;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    try { canvas.toBlob(resolve, type, quality); } catch { resolve(null); }
  });
}

function hasTransparency(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  try {
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
    return false;
  } catch {
    return true; // cannot read: keep alpha to be safe
  }
}

/** The tries after the first encode, as [scale of the first size, quality]: softer first, then smaller. A PNG has no
 *  quality, so it goes straight to the sizes. No try has a longer side under MIN_SIDE. */
function furtherTries(longSide: number, isPng: boolean): [number, number][] {
  const tries: [number, number][] = isPng ? [] : [[1, 0.78], [1, 0.7]];
  for (let scale = 0.8; longSide * scale >= MIN_SIDE; scale *= 0.8) tries.push([scale, 0.7]);
  return tries;
}

export async function shrinkImage(file: Blob, opts: ShrinkOptions): Promise<ShrinkResult> {
  const { maxBytes } = opts;
  const over = (b: Blob) => maxBytes !== undefined && b.size > maxBytes;
  const unchanged = (): ShrinkResult => ({ blob: file, ext: extOf(file), contentType: file.type || 'image/png', tooBig: over(file) });

  if (typeof document === 'undefined' || file.type === 'image/svg+xml') return unchanged();
  if (file.type === 'image/gif' && !over(file)) return unchanged();
  let source: ImageBitmap | HTMLImageElement | null = null;
  try {
    source = await decode(file);
    if (!source) return unchanged();
    const picture = source;
    const srcW = picture.width;
    const srcH = picture.height;
    if (!srcW || !srcH) return unchanged();

    // Source rectangle: the whole image, or its centred square.
    let sx = 0, sy = 0, sw = srcW, sh = srcH;
    if (opts.square && srcW !== srcH) {
      const side = Math.min(srcW, srcH);
      sx = Math.floor((srcW - side) / 2);
      sy = Math.floor((srcH - side) / 2);
      sw = side;
      sh = side;
    }
    const longest = Math.max(sw, sh);
    const scale = longest > opts.maxSide ? opts.maxSide / longest : 1;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return unchanged();
    const draw = (by: number) => {
      canvas.width = Math.max(1, Math.round(sw * by));
      canvas.height = Math.max(1, Math.round(sh * by));
      // Setting the size resets the context.
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(picture, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    };
    draw(scale);

    let out: Blob | null = null;
    if (opts.format !== 'legacy') {
      const webp = await toBlob(canvas, 'image/webp', QUALITY);
      if (webp && webp.type === 'image/webp') out = webp;
    }
    if (!out) {
      out = hasTransparency(ctx, canvas.width, canvas.height)
        ? await toBlob(canvas, 'image/png')
        : await toBlob(canvas, 'image/jpeg', QUALITY);
    }
    if (!out || !out.type) return unchanged();

    if (over(out)) {
      const type = out.type;
      let drawn = 1;
      for (const [by, quality] of furtherTries(Math.max(canvas.width, canvas.height), type === 'image/png')) {
        if (by !== drawn) { draw(scale * by); drawn = by; }
        const next = await toBlob(canvas, type, quality);
        if (next && next.type === type && next.size < out.size) out = next;
        if (!over(out)) break;
      }
    }

    if (!opts.always && out.size >= file.size && !over(file)) return unchanged();
    return { blob: out, ext: EXT[out.type] ?? 'png', contentType: out.type, tooBig: over(out) };
  } catch {
    return unchanged();
  } finally {
    if (source && 'close' in source && typeof source.close === 'function') source.close();
  }
}

/** One year: every upload has a unique file name, so the bytes never change. */
export const ONE_YEAR_CACHE = '31536000';
