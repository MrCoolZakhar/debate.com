import type { Metadata } from 'next';
import Image from 'next/image';
import IntentLink from '@/app/conferences/IntentLink';
import { pageMetadata, SITE_URL, JSONLD_PUBLISHER } from '@/lib/seo';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import CrispButton from '@/components/CrispButton';
import { LogoDisc } from '@/components/LogoDisc';
import { CircleFlag } from '@/components/CircleFlag';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { DATES_TO_BE_DECIDED, formatConferenceDates } from '@/lib/conferenceDates';
import { fetchFeaturedHomepage, todayIso } from '@/lib/listedConferences';
import { isGavellingListing } from '@/lib/listings';
import { placeLabel } from '@/lib/placeLabel';
import { isListedConference } from '@/lib/publicConferences';
import { fetchSiteCounts } from '@/lib/siteCounts';
import { supabase } from '@/lib/supabase';

// /organisers: the landing page for secretariats, proof first (Peter, 23 Dec 2026): real
// conferences around the number, then what they run it with and what it costs. Server-rendered,
// self canonical, in the sitemap, linked from every footer.
//
// Every claim here is true of the product as built: organisers are never charged, participants
// pay exactly the conference's own fee, applicants use one credit per application. The pricing
// example describes per-participant pricing in general and names no competitor.

export const revalidate = 600;

export const metadata: Metadata = pageMetadata({
  title: { absolute: 'Run your Model UN conference free · For organisers | Gavelling' },
  description:
    'List and run your Model UN conference on Gavelling and pay nothing: applications, fit-scored allocations, a payments ledger, a live wall of every committee, and emails. Free for organisers.',
  path: '/organisers',
  ogTitle: 'Run your Model UN conference on Gavelling. Organisers pay nothing.',
  image: `${SITE_URL}/og/organisers.jpg?v=1`,
  imageAlt: 'Run your conference free on Gavelling',
  imageSize: { width: 1200, height: 630 },
});

const FEATURES = [
  { title: 'Applications', body: 'Delegates, delegations, chairs and faculty advisors apply with one Gavelling profile, and you review them from one queue.' },
  { title: 'Allocations', body: 'Countries and committees matched to each applicant’s preferences and record. Adjust by hand, then send them all in one go.' },
  { title: 'Payments', body: 'Participants pay your fee online, or you record what they paid offline. You always see what came in and what is still owed.' },
  { title: 'Live Committees', body: 'Every room runs on Gavelling’s session software, and the secretariat watches all of them live from one page.' },
  { title: 'Emails', body: 'Acceptances, allocations, payment reminders and announcements from ready-made templates, sent to the right people.' },
];

const WALL = 12;

interface WallConference {
  id: string; slug: string; full_name: string; acronym: string | null; city: string | null; country: string | null;
  start_date: string | null; end_date: string | null; dates_tbd: boolean | null;
  logo_url: string; banner_url: string; is_demo: boolean | null; listed_by: string | null;
  expected_delegates: number | null;
}

/** Upcoming conferences run on Gavelling, with the checkmark and pictures of their own: the
 *  homepage's featured ones first, then the largest, two from a country at most. Never a Gavelling
 *  listing, which is not run here and so proves nothing to an organiser. */
async function fetchWall(): Promise<WallConference[]> {
  const [featured, { data, error }] = await Promise.all([
    fetchFeaturedHomepage(),
    supabase
      .from('conferences')
      .select('id, slug, full_name, acronym, city, country, start_date, end_date, dates_tbd, logo_url, banner_url, is_demo, listed_by, expected_delegates')
      .eq('is_public', true)
      .eq('is_verified', true)
      .not('logo_url', 'is', null)
      // Our own /banners/ presets are left out: twelve cards would repeat the same few photos.
      .like('banner_url', 'https://%')
      .gte('end_date', todayIso())
      .order('expected_delegates', { ascending: false, nullsFirst: false })
      .limit(80),
  ]);
  if (error) {
    // The page still says what it is about; the cards return with the next rebuild.
    console.error('[organisers] conferences could not be read:', error.message);
    return [];
  }
  const rank = new Map(featured.map((f, i) => [f.conference_id, i]));
  const perCountry = new Map<string, number>();
  return (data as WallConference[])
    .filter((c) => isListedConference(c) && !isGavellingListing(c))
    .sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999))
    .filter((c) => {
      const n = perCountry.get(c.country ?? '') ?? 0;
      perCountry.set(c.country ?? '', n + 1);
      return n < 2;
    })
    .slice(0, WALL);
}

const CSS = `
.go-page { background: #E9E1D1; color: #1C1410; font-family: var(--font-brand), sans-serif; overflow-x: clip; }
.go-in { width: 100%; max-width: 1360px; margin: 0 auto; padding: 0 16px; }
.go-card { background: #FFFFFF; border-radius: 20px; box-shadow: 0 1px 2px rgba(60,44,20,0.10), 0 10px 24px -12px rgba(60,44,20,0.26); }
.go-wall { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 8px 0 0; margin: 0; }
.go-say { grid-column: 1 / -1; grid-row: 2; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 30px 20px 32px; }
.go-conf { display: flex; flex-direction: column; min-width: 0; color: inherit; text-decoration: none; transition: transform 180ms ease, box-shadow 180ms ease; }
.go-conf:hover { transform: translateY(-3px); box-shadow: 0 2px 4px rgba(60,44,20,0.10), 0 20px 34px -14px rgba(60,44,20,0.36); }
.go-conf:focus-visible, .go-link:focus-visible { outline: 3px solid #1B3828; outline-offset: 3px; }
.go-conf:nth-of-type(n+7) { display: none; }
.go-photo { position: relative; aspect-ratio: 2 / 1; flex: none; border-radius: 20px 20px 0 0; background: linear-gradient(135deg, #EFE3C4, #E4D2A2); }
.go-photo > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: 20px 20px 0 0; }
.go-logo { position: absolute; right: 10px; bottom: -14px; }
.go-body { display: flex; flex-direction: column; gap: 3px; padding: 14px 14px 13px; }
.go-name { font-size: 16px; font-weight: 800; letter-spacing: -0.015em; line-height: 1.15; overflow-wrap: anywhere; }
.go-place { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
.go-dates { font-size: 13px; font-weight: 500; color: #5C5248; line-height: 1.3; }
.go-h1 { margin: 0 0 22px; font-weight: 800; letter-spacing: -0.035em; line-height: 1.02; font-size: clamp(38px, 4.4vw, 62px); text-wrap: balance; }
.go-h1 span { display: block; margin-top: 10px; font-size: clamp(20px, 1.8vw, 26px); font-weight: 600; letter-spacing: -0.015em; color: #5C5248; }
.go-h2 { margin: 0 0 24px; font-weight: 800; letter-spacing: -0.03em; line-height: 1.06; font-size: clamp(30px, 3.2vw, 46px); text-align: center; text-wrap: balance; }
.go-h3 { margin: 0 0 6px; font-size: 20px; font-weight: 800; letter-spacing: -0.015em; line-height: 1.2; }
.go-p { margin: 0; font-size: 16px; line-height: 1.5; color: #4A4238; text-wrap: pretty; }
.go-link { display: inline-flex; align-items: center; min-height: 44px; color: #1B3828; font-size: 16px; font-weight: 700; text-decoration: underline; text-underline-offset: 4px; border-radius: 6px; }
.go-sec { padding-top: clamp(56px, 6vw, 88px); }
.go-feats { display: grid; gap: 14px; }
.go-price { display: grid; gap: 14px; }
.go-zero { display: flex; flex-direction: column; justify-content: center; padding: 26px 24px; }
.go-zero b { font-size: clamp(140px, 17vw, 230px); font-weight: 800; letter-spacing: -0.05em; line-height: 0.82; color: #1B3828; margin-bottom: 22px; }
@media (min-width: 640px) {
  .go-in { padding: 0 24px; }
  .go-wall { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
  .go-conf:nth-of-type(n+7) { display: flex; }
  .go-conf:nth-of-type(n+10) { display: none; }
  .go-name { font-size: 18px; } .go-place, .go-dates { font-size: 14px; }
  .go-feats { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  .go-feats > * { grid-column: span 2; } .go-feats > :nth-child(n+4) { grid-column: span 3; }
}
@media (min-width: 1024px) {
  .go-wall { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .go-say { grid-column: 2 / 5; }
  .go-conf:nth-of-type(n+10) { display: flex; }
  .go-feats { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .go-feats > *, .go-feats > :nth-child(n+4) { grid-column: span 1; }
  .go-price { grid-template-columns: 1.15fr 1fr; grid-template-rows: repeat(3, auto); }
  .go-zero { grid-row: 1 / 4; padding: 34px 36px; }
}
@media (prefers-reduced-motion: reduce) { .go-conf { transition: none; } .go-conf:hover { transform: none; } }
`;

export default async function OrganisersPage() {
  const [wall, counts] = await Promise.all([fetchWall(), fetchSiteCounts()]);

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Gavelling for Model UN organisers',
    url: `${SITE_URL}/organisers`,
    description: 'Run a Model UN conference on Gavelling for free: applications, allocations, payments, live committees and emails.',
    publisher: JSONLD_PUBLISHER,
  };

  return (
    <div className="go-page">
      <style>{CSS}</style>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <SiteNav />

      <main className="go-in">
        {/* The number's card comes first for a screen reader; the grid draws it in the middle. */}
        <section className="go-wall" aria-label="Conferences on Gavelling">
          <div className="go-card go-say" style={wall.length === 0 ? { gridColumn: '1 / -1' } : undefined}>
            <h1 className="go-h1">
              {counts ? `${counts.conferences.toLocaleString('en')} Conferences` : 'Run Your Conference Here'}
              <span>{counts ? 'Yours is free too' : 'It is free for organisers'}</span>
            </h1>
            <CrispButton href="/conferences/new" large>List your conference</CrispButton>
          </div>
          {wall.map((c, i) => (
            <IntentLink key={c.id} href={`/conferences/${c.slug}`} className="go-card go-conf">
              <span className="go-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.banner_url} alt="" loading={i < 6 ? 'eager' : 'lazy'} decoding="async" />
                <span className="go-logo">
                  <LogoDisc
                    src={c.logo_url} alt="" size={52} fallbackText={(c.acronym || c.full_name).slice(0, 3).toUpperCase()}
                    style={{ border: '3px solid #FFFFFF', boxSizing: 'border-box', boxShadow: '0 4px 12px rgba(28,20,16,0.24)' }}
                  />
                </span>
              </span>
              <span className="go-body">
                <span className="go-name">{conferenceAcronymLabel(c) || c.full_name}</span>
                <span className="go-place">
                  <CircleFlag country={c.country} size={16} decorative />
                  <span style={{ minWidth: 0 }}>{placeLabel(c.city, c.country)}</span>
                </span>
                <span className="go-dates">
                  {c.dates_tbd || !c.start_date ? DATES_TO_BE_DECIDED : formatConferenceDates(c.start_date, c.end_date, { style: 'dmy-end-year' })}
                </span>
              </span>
            </IntentLink>
          ))}
        </section>
        <p style={{ margin: '18px 0 0', textAlign: 'center' }}>
          <IntentLink href="/conferences/explore" className="go-link">
            {counts ? `See conferences in ${counts.countries} countries` : 'See the conferences'}
          </IntentLink>
        </p>

        <section className="go-sec">
          <h2 className="go-h2">Your Whole Conference in One Place</h2>
          <Image
            src="/landing/organiser-dashboard.webp" alt="An organiser’s dashboard: applications, committees, payments and activity"
            width={1600} height={1000} sizes="(max-width: 1160px) 100vw, 1100px"
            style={{ display: 'block', width: '100%', maxWidth: 1100, height: 'auto', margin: '0 auto 28px', borderRadius: 20, boxShadow: '0 1px 2px rgba(60,44,20,0.10), 0 26px 50px -22px rgba(60,44,20,0.45)' }}
          />
          <div className="go-feats">
            {FEATURES.map((f) => (
              <div key={f.title} className="go-card" style={{ padding: '18px 18px 20px' }}>
                <h3 className="go-h3">{f.title}</h3>
                <p className="go-p">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="go-sec" style={{ maxWidth: 1100, margin: '0 auto' }}>
          <h2 className="go-h2">What It Costs</h2>
          <div className="go-price">
            <div className="go-card go-zero">
              <b>0</b>
              <h3 className="go-h3" style={{ fontSize: 26 }}>What You Pay</h3>
              <p className="go-p">No set-up fee, no subscription and no charge per delegate. Priced at 1 per delegate per day, 300 delegates over three days would cost you 900.</p>
            </div>
            <div className="go-card" style={{ padding: '22px 24px' }}>
              <h3 className="go-h3">Your Fee, Nothing on Top</h3>
              <p className="go-p">Participants pay exactly the conference fee you set.</p>
            </div>
            <div className="go-card" style={{ padding: '22px 24px' }}>
              <h3 className="go-h3">1 Credit per Application</h3>
              <p className="go-p">Applicants use one credit each time they apply. That is how Gavelling is paid for.</p>
            </div>
            <div className="go-card" style={{ padding: '22px 24px' }}>
              <h3 className="go-h3">Session Software Included</h3>
              <p className="go-p">Every committee room, free, with nothing else to buy.</p>
            </div>
          </div>
        </section>

        <section className="go-sec" style={{ paddingBottom: 'clamp(64px, 7vw, 104px)', textAlign: 'center' }}>
          <h2 className="go-h2">Your Conference, Listed Today</h2>
          <CrispButton href="/conferences/new" size={52}>List your conference</CrispButton>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
