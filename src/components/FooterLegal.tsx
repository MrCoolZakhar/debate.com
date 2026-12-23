// Hover, tap or focus prefetch instead of viewport prefetch (Vercel cost, owner 30 Nov 2026): every page drew
// these links, so each view pre-loaded every route they point at. Same props and look as next/link.
import Link from '@/app/conferences/IntentLink';
import { companyLegalLines } from '@/lib/companyDetails';

/**
 * Shared legal / GDPR strip rendered at the bottom of every site footer.
 *
 * Deliberately hook-free and handler-free so it can be dropped into both server
 * components (e.g. /privacy) and client components. Hover states are static
 * Tailwind classes rather than inline JS so no 'use client' boundary is needed.
 *
 * Only links to routes that exist: the public hubs (/conferences/explore,
 * /conferences/all, /blog), the organiser landing page (/organisers), the two
 * session tools (/create, /join), /store, /munillion, /terms, /privacy (and its #your-rights
 * anchor). Do NOT add a /cookies link here until that page actually exists.
 *
 * Information links only (CLAUDE.md §4): never a list of conferences and never
 * a per-conference link. "All conferences" is a link TO the directory page,
 * which is the crawl path to every conference page and country hub.
 */

// Links were a light taupe the owner could not read (25 Sep 2026): now a
// dark ink, forest and underlined on hover and focus.
const TEXT = '#5A5046';
const RULE = '#DDD4C0';
const LINK = 'text-[#2B241E] font-semibold hover:text-[#1B3828] hover:underline focus-visible:underline underline-offset-[3px] transition-colors';

export default function FooterLegal({ className = '' }: { className?: string }) {
  const companyLines = companyLegalLines();

  // These links are 11.5px text, which gave them a 17px-tall hit area — a third
  // of the 44px tap-target floor, on a row where "Terms of Service" and
  // "Privacy Policy" sit two pixels apart. Padding the anchor (rather than
  // growing the type) makes each one thumb-sized on a phone and leaves the
  // desktop footer exactly as it was. 44px on phones and on any touch screen.
  const hubLink = `${LINK} inline-flex items-center px-1.5 min-h-[44px] md:min-h-0 md:px-0 md:pointer-coarse:min-h-[44px]`;

  return (
    <div
      className={`mx-auto mt-6 flex w-full max-w-5xl flex-col items-center gap-1.5 border-t pt-5 text-center ${className}`}
      style={{ borderColor: RULE, fontFamily: "var(--font-brand), sans-serif" }}
    >
      <nav
        aria-label="Legal"
        className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1"
        style={{ fontSize: '11.5px' }}
      >
        {/* Hub links: every public footer is a crawl path to the hubs that
            list everything else (CLAUDE.md §4, indexability). /conferences/all
            is the server-rendered directory of every conference and country
            hub; the explore grid renders its links client-side. */}
        <Link href="/conferences/explore" className={hubLink}>
          Explore Conferences
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        <Link href="/conferences/all" className={hubLink}>
          All conferences
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        {/* One Blog link and one Guides link (26 Sep 2026): the free posts,
            then the premium guides. */}
        <Link href="/blog" className={hubLink}>
          Blog
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        <Link href="/guides" className={hubLink}>
          Guides
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        {/* "List your conference" goes straight into the creation wizard (owner,
            25 Sep 2026). "For organisers" keeps the organiser landing page
            (server-rendered, in the sitemap) reachable by a plain link, which the
            crawl rule needs (CLAUDE.md §4). */}
        <Link href="/conferences/new" className={hubLink}>
          List your conference
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        <Link href="/organisers" className={hubLink}>
          For organisers
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        {/* Gavelling Crisis's public page (14 Dec 2026): its plain crawl path from every public footer. */}
        <Link href="/crisis" className={hubLink}>
          Crisis committees
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        {/* The Store and the help center are public, indexable pages; this is
            their plain server-rendered crawl path from every public footer. */}
        <Link href="/store" className={hubLink}>
          Store
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        <Link href="/help" className={hubLink}>
          Help Center
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        <Link href="/contact" className={hubLink}>
          Contact
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        <Link href="/about" className={hubLink}>
          About Gavelling
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        {/* The session tools, a plain server-rendered way in to both from
            every public page (the homepage's extra link row that carried them
            was removed on 24 Sep 2026). */}
        <Link href="/create/sessions" className={hubLink}>
          Create a committee
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        <Link href="/join" className={hubLink}>
          Join a session
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        {/* MUNillion, the daily MUN game (prompt 91, 27 Nov 2026). */}
        <Link href="/munillion" className={hubLink}>
          Games
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        <Link href="/terms" className={hubLink}>
          Terms of Service
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        <Link href="/privacy" className={hubLink}>
          Privacy Policy
        </Link>
        <span aria-hidden="true" style={{ color: TEXT, opacity: 0.5 }}>·</span>
        <Link href="/privacy#your-rights" className={hubLink}>
          Your Data &amp; GDPR Rights
        </Link>
      </nav>

      <p style={{ color: TEXT, fontSize: '11px', lineHeight: 1.6 }}>
        We process personal data under the UK GDPR and EU GDPR. To access, correct,
        export or delete your data, see{' '}
        <Link href="/privacy#your-rights" className={LINK}>
          Your Rights
        </Link>{' '}
        or email{' '}
        <a href="mailto:info@gavelling.com" className={LINK}>
          info@gavelling.com
        </a>
        .
      </p>

      {/*
        Company registration details render only once VERIFIED Companies House
        values have been filled into src/lib/companyDetails.ts. Until then this
        block renders nothing at all — never a placeholder, never a guess.
      */}
      {companyLines.length > 0 && (
        <p style={{ color: TEXT, fontSize: '11px', lineHeight: 1.6 }}>
          {companyLines.join(' · ')}
        </p>
      )}
    </div>
  );
}
