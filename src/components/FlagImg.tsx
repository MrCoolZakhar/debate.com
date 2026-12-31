import type { CSSProperties } from 'react';
import { getCircleFlagUrl } from '@/lib/countries';
import { UnknownSeatIcon } from '@/components/UnknownSeatIcon';

interface FlagImgProps {
  code: string;
  size?: number;
  className?: string;
  /** A seat's own crest or its group's crest (see `src/lib/slotGroups.ts`).
   *  When set it replaces the national flag, whole, on a faint ivory disc so a
   *  transparent PNG still reads as one mark. Same disc the flag would have used. */
  logoUrl?: string | null;
  /** Accessible name for the logo (the seat or group name). */
  label?: string;
  /** Applied to the outer disc in both branches, merged AFTER the defaults. */
  style?: CSSProperties;
}

/** A country's flag, always round (Peter, 29 Dec 2026: "make all the country flags circle"). The
 *  square artwork is our own (`public/flags/1x1`), so it fills the disc. `CircleFlag` is the fuller
 *  version, with a monogram for whoever is not a country. */
export function FlagImg({ code, size = 24, className = '', logoUrl, label, style }: FlagImgProps) {
  if (logoUrl) {
    return (
      <span
        className={`inline-flex items-center justify-center flex-shrink-0 ${className}`}
        style={{ width: size, height: size, borderRadius: '50%', backgroundColor: 'rgba(250,248,243,0.85)', overflow: 'hidden', ...style }}
        title={label}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl}
          alt={label ?? code}
          draggable={false}
          style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
        />
      </span>
    );
  }
  // Not a country (a custom speaker, a press seat): the unknown-user badge, never a globe.
  const src = getCircleFlagUrl(code);
  if (!src) return <UnknownSeatIcon size={size} className={className} />;
  return (
    <img
      src={src}
      alt={code}
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size, minWidth: size, borderRadius: '50%', objectFit: 'cover', display: 'inline-block', boxShadow: '0 0 0 1px rgba(28,20,16,0.12)', ...style }}
      className={className}
      onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
    />
  );
}
