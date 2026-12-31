import { cache } from 'react';
import type { Metadata } from 'next';
import { absoluteUrl, pageMetadata } from '@/lib/seo';
import { supabase } from '@/lib/supabase';
import SiteFooter from '@/components/SiteFooter';
import SpotlightShelf from '@/components/conferences/SpotlightShelf';
import { loadSpotlights, spotlightsFor } from '@/lib/runningSpotlights';
import type { JobBoardPage, JobListingResult } from '@/lib/jobBoard';
import { cleanFilters } from '@/lib/jobBoard';
import { readJobShare } from '@/lib/jobShare';
import { jobOgImageUrl } from '@/lib/ogVersion';
import { warmOgImage } from '@/lib/ogWarm';
import JobBoardClient from '../../jobs/JobBoardClient';
import { jobFiltersOf, paramSource, readJobQuery } from '../../jobs/jobQuery';

// /jobs, the Job Board (docs/conferences/job-board.md). The first page of
// job_board() for the filters in the URL is read HERE, signed out, so the
// list is in the raw HTML for search engines (each card is a plain <a href>).
// A shared ?listing= link is read here too, so the listing draws at once.
// Everything after that is the client's: the signed-in reads, the tabs, the
// filters and the apply pop-up.

const SIZE = { width: 1200, height: 630 };

const BOARD: Metadata = pageMetadata({
  title: 'MUN Job Board: Chair, Secretariat and Staff Roles',
  description: 'Open chair, secretariat and staff roles at Model UN conferences worldwide. Apply in minutes with your Gavelling profile.',
  path: '/explore/jobs',
  image: 'https://gavelling.com/og/jobs.jpg?v=1',
  imageAlt: 'MUN Job Board: chair, secretariat and staff roles',
  imageSize: SIZE,
});

/** A shared listing previews as itself: its role, its conference's photo (/api/og/job). */
export async function generateMetadata({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { listing } = readJobQuery(paramSource(await searchParams));
  const detail = await readListing(listing);
  const share = detail && listing ? await readJobShare(supabase, listing, detail) : null;
  if (!share || !listing) return BOARD;
  const image = jobOgImageUrl(listing, share);
  warmOgImage(image);
  const name = share.conference ? `${share.title} at ${share.conference}` : share.title;
  return {
    ...pageMetadata({
      title: name,
      description: `${name}. Read the role and apply on the MUN Job Board.`,
      // Its own og:url: preview apps keep one picture per og:url, so /jobs here would show the board's.
      path: `/explore/jobs?listing=${listing}`,
      image, imageAlt: name, imageSize: SIZE,
    }),
    // Search engines still file every listing under the board.
    alternates: { canonical: absoluteUrl('/explore/jobs') },
  };
}

const IVORY = '#EDE7D8';
// The paper grain every public page lays over the ivory (as Explore does).
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23grain)' opacity='1'/%3E%3C/svg%3E")`;

const FIRST_PAGE = 32; // the client's PAGE_SIZE

async function readFirstPage(filters: ReturnType<typeof jobFiltersOf>): Promise<JobBoardPage | null> {
  try {
    const { data, error } = await supabase.rpc('job_board', { p_filters: cleanFilters(filters), p_limit: FIRST_PAGE, p_offset: 0 });
    if (error || !data) return null;
    const d = data as Partial<JobBoardPage>;
    return { total: Number(d.total ?? 0), items: Array.isArray(d.items) ? d.items : [], live: !!d.live };
  } catch {
    return null;
  }
}

// Once per request: the metadata and the page both ask for it.
const readListing = cache(async (id: string | null): Promise<JobListingResult | null> => {
  if (!id) return null;
  try {
    const { data, error } = await supabase.rpc('job_listing_get', { p_id: id });
    if (error || !data || !(data as { ok?: boolean }).ok) return null;
    return data as JobListingResult;
  } catch {
    return null;
  }
});

export default async function JobsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = readJobQuery(paramSource(await searchParams));
  const [page, detail, spots] = await Promise.all([readFirstPage(jobFiltersOf(query)), readListing(query.listing), loadSpotlights()]);

  return (
    <div className="relative flex flex-col min-h-screen" style={{ backgroundColor: IVORY, overflowX: 'clip', fontFamily: 'var(--font-brand), sans-serif' }}>
      <div
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden
        style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }}
      />
      <div className="relative z-10 flex flex-col flex-1">
        {/* A failed server read leaves the client to read the board itself;
            it then shows its own skeletons and, if that fails too, the error. */}
        {/* The footer is drawn by the client: on the landing, never in the split view. */}
        <JobBoardClient initialQuery={query} initialPage={page} initialError={null} initialDetail={detail} footer={<>
          <SpotlightShelf conferences={spotlightsFor(spots)} title="Going as a Delegate?" style={{ width: '100%', maxWidth: 1760, margin: '0 auto', padding: '20px clamp(16px, 4vw, 48px) 56px' }} />
          <SiteFooter />
        </>} />
      </div>
    </div>
  );
}
