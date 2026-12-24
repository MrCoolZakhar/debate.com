'use client';

// A premium guide on a shelf of free ones (/blog, Peter, 23 Dec 2026: "always have
// premium ones on a highlighted card there, they drive sales"): one wide card with the
// gold edge. The server renders it locked; a reader who can open it sees "Yours",
// "Included" or "Free today" once guide_access answers.

import Link from '@/app/conferences/IntentLink';
import { LockOpen } from 'lucide-react';
import { guideCover } from '@/lib/premiumGuides/covers';
import type { GuideMeta } from '@/lib/premiumGuides/types';
import { useGuideAccess } from '@/lib/useGuideAccess';
import GuideOwnedMark from '@/components/premiumGuides/GuideOwnedMark';

export default function GuideHighlight({ guide }: { guide: Pick<GuideMeta, 'slug' | 'title' | 'promise' | 'audience' | 'readingMinutes'> }) {
  const a = useGuideAccess(guide.slug);
  const readable = !!a?.can_read;
  const freeToday = readable && !!a?.free_today && !a.unlocked && !a.unlimited;
  return (
    <Link href={`/guides/${guide.slug}`} className="gvg-hi">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="gvg-hi-img" src={guideCover(guide.slug)} alt="" loading="lazy" />
      <span className="gvg-hi-text">
        <span className="gvg-hi-kind">Premium guide for {guide.audience.toLowerCase()}</span>
        <h3 className="gvg-hi-title">{guide.title}</h3>
        <span className="gvg-hi-line">{guide.promise.replace(/\.$/, '')}</span>
      </span>
      <span className="gvg-hi-end">
        <span className="gvg-hi-go">{readable ? 'Read' : 'Open guide'}</span>
        <span className="gvg-hi-price">
          {freeToday
            ? <span className="inline-flex items-center gap-1"><LockOpen size={14} strokeWidth={2.4} aria-hidden />Free today</span>
            : readable ? <GuideOwnedMark slug={guide.slug} access={a} /> : 'Included with Unlimited, or 1 credit'}
        </span>
      </span>
    </Link>
  );
}
