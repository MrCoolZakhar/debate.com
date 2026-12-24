/**
 * GET /api/og/job/[id]/[v]: the share card of one Job Board listing (Peter, 23 Dec 2026). The
 * conference's photo with the role under it, so a listing shared in WhatsApp says what the role is.
 *
 * `[v]` only makes the URL change when something drawn changes (`jobOgImageUrl` in
 * src/lib/ogVersion.ts). Node runtime for sharp; the images share one 2.5 s budget and a card
 * drawn without one of them is cached for 5 minutes, like the conference card.
 */
import { supabase } from '@/lib/supabase';
import { formatConferenceDates } from '@/lib/conferenceDates';
import { readJobShare, type JobShare } from '@/lib/jobShare';
import { versionToken } from '@/lib/ogVersion';
import { placeLabel } from '@/lib/placeLabel';
import { CARD_WIDTH, fallbackCard, renderCard } from '../../../_shared/card';
import { cardLetters, PhotoCard, PHOTO_HEIGHT, type PhotoCardLine } from '../../../_shared/photoCard';
import { bannerFetchUrl, loadBannerDataUri, loadFlagDataUri, loadLogo } from '../../../_shared/remoteImage';
import { withinBudget } from '../../../_shared/budget';

export const runtime = 'nodejs';

function linesFor(job: JobShare, flag: string | null): PhotoCardLine[] {
  const online = job.format === 'online';
  const town = online ? 'Online' : placeLabel(job.city, null) || (job.country ?? '');
  const dates = formatConferenceDates(job.start_date, job.end_date, { style: 'dmy-end-year', fallback: '' });
  const when = [town, dates].filter(Boolean).join(', ');
  return [
    ...(job.conference ? [{ text: job.conference, strong: true }] : []),
    ...(when ? [{ text: when, flag: online ? null : flag }] : []),
  ];
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; v: string }> }): Promise<Response> {
  const { id, v } = await params;
  const job = await readJobShare(supabase, id);
  if (!job) {
    // An image, never a 404: a scraper that gets one drops the picture and remembers it.
    const res = await renderCard(fallbackCard(), { degraded: true });
    res.headers.set('X-Og-Version', versionToken(v));
    return res;
  }

  let degraded = false;
  const late = () => { degraded = true; };
  const listing = job.listed_by === 'gavelling';
  const [photo, logo, flag] = await Promise.all([
    withinBudget(loadBannerDataUri(bannerFetchUrl(job.banner_url), CARD_WIDTH, PHOTO_HEIGHT, listing, 84), late),
    withinBudget(loadLogo(job.logo_url, 176, listing), late),
    withinBudget(loadFlagDataUri(job.country), late),
  ]);
  const res = await renderCard(
    <PhotoCard photo={photo} logo={logo} letters={cardLetters(job.conference, null)} title={job.title} lines={linesFor(job, flag)} />,
    { degraded },
  );
  res.headers.set('X-Og-Version', versionToken(v));
  return res;
}
