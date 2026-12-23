'use client';

// The older name for `PersonFace`, kept for the pages that already import it.

import PersonFace from '@/components/PersonFace';

export default function Avatar({ url, name, size = 26 }: {
  url: string | null;
  name: string;
  size?: number;
  /** Every face is round since 23 Dec 2026; still accepted from older callers. */
  rounded?: boolean;
}) {
  return <PersonFace url={url} name={name} size={size} />;
}
