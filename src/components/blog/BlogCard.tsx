/**
 * The card a post wears on the index and in the "keep reading" block.
 *
 * In "keep reading": the cover, shelf, headline, standfirst, then date and
 * reading time as plain typography. On /blog (`compact`): a small picture, the
 * headline and a line or two of overview.
 *
 * The whole card is ONE anchor, so the hit area is the card and the link is a
 * plain server-rendered <a href> (CLAUDE.md §4: every sitemap URL must be
 * reachable by one from another sitemap page).
 */

// Hover, tap or focus prefetch, never on sight (Vercel cost, 30 Nov 2026).
import Link from '@/app/conferences/IntentLink';
import { CalendarDays, Clock } from 'lucide-react';
import type { BlogPost } from '@/app/blog/posts';
import { SHELVES, formatPostDate, postOverview } from './blogTaxonomy';
import GuidePlate from './GuidePlate';
import { CardPhoto } from './BlogPhoto';

const C = {
  ink: '#1C1410',
  inkSoft: '#55483C',
  muted: '#6B5F52',
};

function Meta({ post }: { post: BlogPost }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]" style={{ color: C.muted }}>
      <span className="inline-flex items-center gap-1.5">
        <CalendarDays size={14} strokeWidth={2.1} aria-hidden="true" />
        <time dateTime={post.updated ?? post.date}>{formatPostDate(post.updated ?? post.date)}</time>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Clock size={14} strokeWidth={2.1} aria-hidden="true" />
        {post.readingMinutes} min read
      </span>
    </div>
  );
}

export default function BlogCard({
  post,
  compact = false,
}: {
  post: BlogPost;
  compact?: boolean;
}) {
  const shelf = SHELVES[post.category];
  const Icon = shelf.icon;
  // An edition of Gavelling Monthly shows the series name instead of its shelf's.
  const label = post.series === 'monthly' ? 'Gavelling Monthly' : shelf.label;

  // Every card on /blog: the picture beside the title and a line or two about it.
  if (compact) {
    return (
      <Link
        href={`/blog/${post.slug}`}
        className="gv-card flex h-full items-start gap-3.5 rounded-[20px] p-3 no-underline"
      >
        <div className="w-[96px] shrink-0 overflow-hidden rounded-[10px]" style={{ aspectRatio: '1 / 1' }}>
          {post.photo ? (
            <CardPhoto id={post.photo} thumb />
          ) : (
            <GuidePlate category={post.category} slug={post.slug} tone="light" bare />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5 pr-1">
          <h3
            className="m-0 font-extrabold [overflow-wrap:anywhere]"
            style={{ color: C.ink, fontSize: '15.5px', lineHeight: 1.25, letterSpacing: '-0.012em' }}
          >
            {post.title}
          </h3>
          <p className="m-0 text-[13.5px] leading-[1.42] [text-wrap:pretty]" style={{ color: C.inkSoft }}>
            {postOverview(post.description)}
          </p>
        </div>
      </Link>
    );
  }

  return (
    <Link
      href={`/blog/${post.slug}`}
      className="gv-card flex h-full flex-col overflow-hidden rounded-[20px] no-underline"
      style={{ '--gv-accent': shelf.accent } as React.CSSProperties}
    >
      <div style={{ aspectRatio: '400 / 250' }}>
        {post.photo ? (
          <CardPhoto id={post.photo} />
        ) : (
          <GuidePlate category={post.category} slug={post.slug} tone="light" />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-5">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold" style={{ color: shelf.accent }}>
          <Icon size={15} strokeWidth={2.3} aria-hidden="true" />
          {label}
        </span>
        <h3
          className="m-0 font-extrabold"
          style={{ color: C.ink, fontSize: '17.5px', lineHeight: 1.26, letterSpacing: '-0.008em' }}
        >
          {post.title}
        </h3>
        <p className="m-0 text-[14px] leading-[1.58]" style={{ color: C.inkSoft }}>
          {post.description}
        </p>
        <div className="mt-auto pt-2.5">
          <Meta post={post} />
        </div>
      </div>
    </Link>
  );
}
