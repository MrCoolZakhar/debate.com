'use client';

// ── The conference's public link ────────────────────────────────────────────
//
// The link is the vanity /<acronym> when that acronym resolves to THIS
// conference (public, unambiguous; src/lib/vanity.ts decides, with the same
// cached anon read the [slug] route uses), else the canonical
// /conferences/<slug>. No em dashes in this file's copy.

import { useEffect, useState } from 'react';
import { normalizeVanity, resolveConferenceVanity } from '@/lib/vanity';

type ShareConference = { slug: string; acronym: string | null; full_name: string; is_public: boolean };

/** The URL to share. Starts canonical and upgrades to the vanity path once
 *  the resolver confirms the acronym points at this very conference. */
export function useConferencePublicUrl(conference: ShareConference): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://gavelling.com';
  const canonical = `${origin}/conferences/${conference.slug}`;
  const [vanity, setVanity] = useState<{ slug: string; url: string } | null>(null);

  useEffect(() => {
    const key = normalizeVanity(conference.acronym ?? '');
    if (!conference.is_public || !key) return;
    let cancelled = false;
    resolveConferenceVanity(key).then(slug => {
      if (cancelled || slug !== conference.slug) return;
      setVanity({ slug: conference.slug, url: `${window.location.origin}/${key}` });
    });
    return () => { cancelled = true; };
  }, [conference.acronym, conference.slug, conference.is_public]);

  return vanity && vanity.slug === conference.slug && conference.is_public ? vanity.url : canonical;
}


