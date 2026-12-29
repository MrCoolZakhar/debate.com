/**
 * ArticleLayout: every blog post's page, above and below its prose.
 *
 * A post file is now its metadata, its JSON-LD, and its words. Everything else
 * lives here, so the section cannot drift again: the 34 posts that existed
 * before this each hand-rolled a stylesheet, a header, a back link and a call
 * to action, and by the end no two of them agreed on a measure, a heading size
 * or a table width.
 *
 * ONE PROP IS REQUIRED: `slug`. Title, description, shelf, date, reading time
 * and cover art are all read from the manifest (src/app/blog/posts.ts), so the
 * index card and the article can never disagree about a post.
 *
 * The product banners (top, middle, bottom) are placed here too, for every
 * post at once: see ProductBanners.tsx.
 *
 * See docs/blog-authoring.md for the post template.
 */

// Hover, tap or focus prefetch, never on sight (Vercel cost, 30 Nov 2026).
import Link from '@/app/conferences/IntentLink';
import { ChevronRight } from 'lucide-react';
import { articles } from '@/app/blog/posts';
import { SHELVES, formatPostDate } from './blogTaxonomy';
import ArticleToc from './ArticleToc';
import RelatedGuides from './RelatedGuides';
import BlogChrome from './BlogChrome';
import BlogVideo from './BlogVideo';
import { collectHeadings, insertBeforeH2 } from './prose';
import { TopBanner, MiddleBanner, BottomBanner, leadsWithOrganisers } from './ProductBanners';
import { AuthorByline, AuthorBox } from './AuthorCredit';
import { HeroPhoto, PhotoCredit } from './BlogPhoto';
import type { PhotoId } from './photos';

const C = { ink: '#1C1410', inkSoft: '#55483C', muted: '#75654F' };

/** Where the article opens on another photo than its card: the posts whose card
 *  is a drawing, and the Krillion guide (Peter picked this one, 29 Dec 2026). */
const HERO: Partial<Record<string, PhotoId>> = {
  'games-like-krillion': 'mun-taipei-placards',
  'moderated-vs-unmoderated-caucus': 'mun-unmoderated-caucus',
  'mun-delegate-script': 'mun-keynote-podium',
  'mun-position-paper-template': 'mun-delegate-notes',
  'gavelling-october-2026-update': 'mun-thessaloniki-council',
  'gavelling-november-2026-update': 'mun-scimun-placards',
  'gavelling-december-2026-update': 'mun-general-assembly-hemicycle',
};

function Breadcrumb({ shelfLabel, shelfKey }: { shelfLabel: string; shelfKey: string }) {
  const sep = <ChevronRight size={14} strokeWidth={2.4} aria-hidden="true" style={{ color: '#B3A48F', flex: 'none' }} />;
  const link = 'no-underline transition-colors hover:text-[#1C1410]';
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[13px] sm:text-[14px]" style={{ color: C.muted }}>
      <Link href="/" className={link} style={{ color: C.muted }}>
        Home
      </Link>
      {sep}
      <Link href="/blog" className={link} style={{ color: C.muted }}>
        MUN guides
      </Link>
      {sep}
      <Link href={`/blog#${shelfKey}`} className={link} style={{ color: C.muted }}>
        {shelfLabel}
      </Link>
    </nav>
  );
}

export default function ArticleLayout({
  slug,
  title,
  dek,
  pitch = 'Run your next committee on Gavelling: roll call, speakers, motions and voting in one place.',
  children,
}: {
  /** The post's slug. Everything else is looked up from the manifest. */
  slug: string;
  /** Only when the article's own headline should differ from the manifest
   *  title (which is written for a search result and can be longer). */
  title?: string;
  /** Only when the standfirst should differ from the manifest description. */
  dek?: string;
  /** The line in the top product banner (shown from 640px up). Say what
   *  THIS guide's reader gets. */
  pitch?: string;
  children: React.ReactNode;
}) {
  const post = articles.find((a) => a.slug === slug);
  if (!post) {
    // A post file with a slug that is not in the manifest would be invisible to
    // the sitemap, the index and the cross-links. Fail loudly at render rather
    // than ship an orphan page that nothing links to.
    throw new Error(
      `ArticleLayout: "${slug}" is not in src/app/blog/posts.ts. Add it to the manifest (see docs/blog-authoring.md).`,
    );
  }

  const shelf = SHELVES[post.category];
  const photo = HERO[post.slug] ?? post.photo ?? 'un-general-assembly';

  // The three product banners (ProductBanners.tsx). An organiser post leads
  // with the organiser banner and ends on the session one; every other post
  // the other way round. The first two sit inside the prose, at a section break.
  const lead = leadsWithOrganisers(post.slug, post.category) ? 'organisers' : 'sessions';
  const tail = lead === 'organisers' ? 'sessions' : 'organisers';
  const withMiddle = insertBeforeH2(children, 'middle', <MiddleBanner />);
  const body = insertBeforeH2(withMiddle, 'first', <TopBanner variant={lead} line={pitch} />);

  return (
    <BlogChrome>
      {/* A wide photo with the article as a white sheet over it (Peter, 29 Dec 2026).
          The shelf's colour is published here for the list marks and checks. */}
      <div style={{ '--gv-accent': shelf.accent } as React.CSSProperties}>
        <div className="gv-hero">
          <HeroPhoto id={photo} />
        </div>

        <div className="gv-page">
          <div className="gv-sheet">
            <header>
              <Breadcrumb shelfLabel={shelf.label} shelfKey={shelf.key} />

              <h1
                className="m-0 mt-4 font-extrabold [text-wrap:balance]"
                style={{ color: C.ink, fontSize: 'clamp(30px, 5.2vw, 48px)', lineHeight: 1.08, letterSpacing: '-0.025em' }}
              >
                {title ?? post.title}
              </h1>

              <p
                className="m-0 mt-4 [text-wrap:pretty]"
                style={{ color: C.inkSoft, fontSize: 'clamp(17px, 2.2vw, 20px)', lineHeight: 1.5 }}
              >
                {dek ?? post.description}
              </p>

              {post.author ? (
                <div className="mt-6">
                  <AuthorByline author={post.author} />
                </div>
              ) : null}

              <div className="mt-5 flex flex-wrap items-baseline gap-x-5 gap-y-1.5 text-[14px]" style={{ color: C.inkSoft }}>
                {post.series === 'monthly' ? (
                  <Link href={`/blog#${shelf.key}`} className="font-bold no-underline hover:underline" style={{ color: C.ink }}>
                    Gavelling Monthly
                  </Link>
                ) : null}
                <time dateTime={post.updated ?? post.date}>{formatPostDate(post.updated ?? post.date)}</time>
                <span>{post.readingMinutes} minute read</span>
                <PhotoCredit id={photo} />
              </div>
            </header>

            <ArticleToc items={collectHeadings(children)} />

            <article className="gv-prose">{body}</article>
            {post.author ? <AuthorBox author={post.author} /> : null}
          </div>

          <div className="mt-8 sm:mt-10">
            <BottomBanner variant={tail} />
          </div>

          <div className="mt-14">
            <RelatedGuides currentSlug={post.slug} />
          </div>

          {/* The full chair guide video, as on /sessions (owner, 31 Oct 2026). */}
          <div className="mt-14">
            <BlogVideo />
          </div>
        </div>
      </div>
    </BlogChrome>
  );
}
