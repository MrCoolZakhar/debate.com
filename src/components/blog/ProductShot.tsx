/**
 * A picture of a real Gavelling screen inside a "how to use Gavelling" article.
 *
 *   <ProductShot name="chair-gsl" width={1312} height={820} alt="...">Caption without a full stop</ProductShot>
 *
 * The files live in public/blog/screens/<name>.webp and are the live interface redrawn with made-up
 * data (a Security Council room, generic first names), saved at 2x: `width` and `height` are the
 * drawn size, so the picture stays sharp on a retina screen. Bump `v` when a picture is redrawn.
 *
 * Eager, never lazy (CLAUDE.md: no lazy loading of images); `unoptimized` because the file is already
 * a small WebP at the size it is shown, so the image optimiser would only add a paid transformation.
 * Server component, no state.
 */

import Image from 'next/image';

export default function ProductShot({
  name,
  width,
  height,
  alt,
  v = 1,
  maxWidth,
  children,
}: {
  name: string;
  /** Drawn width in CSS pixels (the file is twice this). */
  width: number;
  /** Drawn height in CSS pixels. */
  height: number;
  alt: string;
  v?: number;
  /** Cap the picture's width in CSS pixels (a single phone), centred in the column. */
  maxWidth?: number;
  /** The caption: one short sentence, no full stop. */
  children?: React.ReactNode;
}) {
  return (
    <figure className="m-0 my-7" style={maxWidth ? { maxWidth, marginInline: 'auto' } : undefined}>
      <Image
        src={`/blog/screens/${name}.webp?v=${v}`}
        alt={alt}
        width={width}
        height={height}
        loading="eager"
        unoptimized
        sizes="(min-width: 768px) 720px, 100vw"
        className="block h-auto w-full"
        style={{ borderRadius: 14, boxShadow: '0 18px 40px rgba(27,56,40,0.16)' }}
      />
      {children && (
        <figcaption className="mt-3 text-[13px] leading-[1.5]" style={{ color: '#4A4238' }}>
          {children}
        </figcaption>
      )}
    </figure>
  );
}
