'use client';

// ─────────────────────────────────────────────────────────────────────────────
// V1 · "Stagefront", the full composition (owner-approved evolution, restructured).
//
// Composition, top to bottom (Peter's Round 4, 22 Dec 2026):
//   1. Hero: the photo as a rounded card, two buttons, up to three promoted conferences
//   2. "Chairing today?"        (HomeTop.tsx)
//   3. MUNillion, today's game  (HomeTop.tsx; on a phone it comes before 2)
//   4. "Running a conference?"  (HomeTop.tsx)
//   5. The circuit in numbers
//   6. Job Board (JobBoardSection.tsx), Learn MUN, the role carousel, Conferences near you
//   7. "What is Model UN?" beside "What is Gavelling?" (HomeSections.tsx)
//   8. The one site footer (src/components/SiteFooter.tsx)
//
// The near-you row uses the shared ConferenceCard, the one Explore renders.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
// Hover, tap or focus prefetch, never on sight (Vercel cost, 3 Dec 2026).
import Link from '@/app/conferences/IntentLink';
import Image from 'next/image';
import { motion, type PanInfo } from 'framer-motion';
import { ChevronLeft, ChevronRight, MapPin, Search } from 'lucide-react';
import SiteNav from '@/components/SiteNav';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { UN_COUNTRIES } from '@/lib/countries';
import { rankNearbyMixed } from '@/lib/nearbyConferences';
import { ConferenceCard } from '../ConferenceCard';
import SiteFooter from '@/components/SiteFooter';
import { GoldWord } from '@/components/BrandHeading';
import {
  LabConference, RatingSummary,
  CREAM, FOREST, GOLD, IVORY, PALE_GOLD, SANS,
  isConcluded,
} from './shared';
import { recordSpotlightClick, recordSpotlightView, type FeaturedRow } from '@/lib/spotlight';
import { PREVIEW_CLICK_HINT, PreviewHint, SpotlightPreviewBar, previewFeaturedRow, useSpotlightPreview } from '@/lib/spotlightPreview';
import { AboutCards, LearnMunSection, type HomeGuide } from './HomeSections';
import { ChairingSection, HOME_TOP_CSS, MunillionBanner, PromotedCard, RunningSection } from './HomeTop';
import CrispButton from '@/components/CrispButton';
import JobBoardSection from './JobBoardSection';
import type { JobCard as JobCardData } from '@/lib/jobBoard';
import { isGavellingListing } from '@/lib/listings';

// Ink-on-cream tokens for the light slabs.
const INK = '#1C1410';
/** Most cards in the "Conferences near you" row (it scrolls; See every conference covers the rest). */
const NEAR_MAX = 24;
const INK_55 = '#6B5F52';

// The role carousel ("One platform, every role"), one slide per way to be on the circuit.
// Recovered from the pre-neumorphic build (photo card, forest scrim, gold
// primary pill), with one evolution: each slide LEADS with the ROLE as a
// huge Outfit-900 uppercase wordmark, the dominant element on the slide —
// and the short supporting line sits beneath it.
interface RoleSlide {
  role: string; // rendered uppercase, Outfit 900, the biggest words on the slide
  blurb: string;
  image: string;
  imageAlt: string;
  primary: { label: string; href: string };
  secondary?: { label: string; href: string };
}

// Exactly three roles, arranged so the carousel opens on the SECRETARIAT /
// organise path as the primary (centre) slide, with DELEGATES peeking on the
// left and CHAIRS peeking on the right. The array order encodes that layout:
// index 0 is the centre slide; index 1 (Chairs) resolves to the +1 right peek
// and index 2 (Delegates) wraps to the -1 left peek. It loops among these three.
const ROLE_SLIDES: RoleSlide[] = [
  {
    role: 'Secretariat',
    blurb: 'The machine behind the weekend: run applications, allocations, delegations and communications from one place. The whole show, zero fees.',
    image: '/roles/secretariat.webp',
    imageAlt: 'Secretariat staff coordinating a conference',
    primary: { label: 'See open roles', href: '/jobs' },
    secondary: { label: 'List your conference', href: '/conferences/new' },
  },
  {
    role: 'Chairs',
    blurb: 'Gavel in hand: scoring, motions and the speakers list, run live from one dashboard.',
    image: '/roles/chair-card.webp',
    imageAlt: 'A chair presiding over committee from the dais',
    primary: { label: 'Explore chairing roles', href: '/jobs' },
    secondary: { label: 'My conferences', href: '/account/conferences?tab=chair' },
  },
  {
    role: 'Delegates',
    blurb: 'Browse the circuit, apply once with your Gavelling profile, and build a MUN CV that writes itself.',
    image: '/roles/delegate.webp',
    imageAlt: 'A delegate speaking in committee',
    primary: { label: 'Explore conferences', href: '/conferences/explore' },
    secondary: { label: 'My conferences', href: '/account/conferences?tab=delegate' },
  },
];

// Resolve a Vercel ISO-3166 alpha-2 code (e.g. "GB") to a full country name
// so it can be matched against conference.country ("United Kingdom").
function countryNameFromCode(code: string | null | undefined): string | null {
  if (!code) return null;
  const hit = UN_COUNTRIES.find(c => c.code.toUpperCase() === code.toUpperCase());
  return hit?.name ?? null;
}

interface GeoResult {
  code: string | null;    // ISO alpha-2
  country: string | null; // full name
  city: string | null;
}

export default function VariantStagefront({
  conferences,
  stats,
  guides = [],
  featured = [],
  jobs = [],
}: {
  conferences: LabConference[];
  /** featured_conferences('homepage'): the hero's "up next" rail. */
  featured?: FeaturedRow[];
  ratings: Record<string, RatingSummary>; // accepted for caller compatibility (season ledger removed)
  /** Platform-wide totals (all conferences, not just the published ones the
   *  cards are drawn from). Null until the RPC lands. */
  stats?: { total_conferences: number; published_conferences: number; countries: number } | null;
  /** The "Learn MUN" guides, picked from the blog manifest on the server. */
  guides?: HomeGuide[];
  /** job_homepage(): up to 6 job cards in the owner's order, read on the server. */
  jobs?: JobCardData[];
}) {
  const router = useRouter();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Conference ids the signed-in viewer already applied to, cards show
  // APPLIED instead of the APPLY pill. RLS returns only the viewer's own rows.
  // memberIds: conferences the viewer is already PART of (organiser via
  // conferences.organizer_id or a conference_organizers row, or an application
  // that reached accepted/assigned/checked-in), those cards show VIEW →
  // instead. Three batched queries total, no per-card work; anonymous viewers
  // skip all of it.
  const { user, session, loading: authLoading } = useAuth();
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());
  const [memberIds, setMemberIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (authLoading) return;
    if (!user || !session) { void Promise.resolve().then(() => { setAppliedIds(new Set()); setMemberIds(new Set()); }); return; }
    let cancelled = false;
    (async () => {
      const authed = getAuthedClient(session.access_token);
      const [appsRes, orgRes, ownedRes] = await Promise.all([
        authed.from('applications').select('conference_id, status').eq('user_id', user.id),
        authed.from('conference_organizers').select('conference_id').eq('user_id', user.id),
        authed.from('conferences').select('id').eq('organizer_id', user.id),
      ]);
      if (cancelled) return;
      const apps = (appsRes.data as { conference_id: string; status: string | null }[]) ?? [];
      setAppliedIds(new Set(apps.map(a => a.conference_id)));
      const MEMBER_STATUSES = new Set(['accepted', 'assigned', 'checked-in']);
      const member = new Set<string>();
      for (const a of apps) if (a.status && MEMBER_STATUSES.has(a.status)) member.add(a.conference_id);
      for (const o of ((orgRes.data as { conference_id: string }[]) ?? [])) member.add(o.conference_id);
      for (const c of ((ownedRes.data as { id: string }[]) ?? [])) member.add(c.id);
      setMemberIds(member);
    })();
    return () => { cancelled = true; };
  }, [authLoading, user, session]);

  // The hero's "up next" rail comes from featured_conferences('homepage')
  // (src/lib/spotlight.ts): today's booked Gavelling Spotlights first, then the
  // empty slots filled with the upcoming conferences with the most accepted
  // delegates. Read on the server (src/app/page.tsx), so the first paint does
  // not jump. Each row is matched to the listed conference by id for its
  // delegate price and delegate count; a row not in the list (a private one
  // with a booking, say) is drawn from the row's own fields.
  // "Preview Spotlight" (prompt 128): ?spotlight_preview=<id> for the people
  // who manage that conference puts its Spotlight first in the rail, the other
  // slots today's rows minus it. Nobody else sees any of it.
  const spotPreview = useSpotlightPreview('homepage');
  const previewing = spotPreview.status === 'checking' || spotPreview.status === 'active';
  const previewId = spotPreview.preview?.conference.id ?? null;
  const upcomingTrio = useMemo(() => {
    const byId = new Map(conferences.map(c => [c.id, c]));
    const rows = spotPreview.preview
      ? [previewFeaturedRow(spotPreview.preview), ...featured.filter(f => f.conference_id !== spotPreview.preview!.conference.id)]
      : featured;
    return rows.slice(0, 3).map(f => {
      const listed = byId.get(f.conference_id);
      const conf: LabConference = listed ?? {
        id: f.conference_id, slug: f.slug, full_name: f.full_name ?? '', acronym: f.acronym ?? '',
        city: f.city ?? '', country: f.country ?? '', start_date: f.start_date ?? '', end_date: f.end_date ?? '',
        fee_amount: 0, fee_currency: 'USD', expected_delegates: 0, logo_url: f.logo_url, banner_url: f.banner_url,
      };
      return { conf, spotlight: !!f.is_spotlight, bookingId: f.booking_id };
    });
  }, [conferences, featured, spotPreview.preview]);

  // One 'view' per browser session per spotlight booking shown here. A
  // preview (or a flag still being checked) records nothing.
  useEffect(() => {
    if (previewing) return;
    for (const t of upcomingTrio) if (t.spotlight) recordSpotlightView(t.bookingId);
  }, [upcomingTrio, previewing]);

  // ── Geolocation ────────────────────────────────────────────────────────────
  // /api/geo only: Vercel's IP-country header, first party. There is NO
  // third-party fallback (a keyless IP API used to be called here, which the
  // privacy policy does not allow): when Vercel cannot place the visitor (local
  // dev, a VPN), the row simply keeps the soonest-first answer the server drew.
  const [geo, setGeo] = useState<GeoResult | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/geo');
        if (!res.ok) return;
        const data = await res.json();
        const code = typeof data.countryCode === 'string' && /^[A-Za-z]{2}$/.test(data.countryCode) ? data.countryCode.toUpperCase() : null;
        const country = countryNameFromCode(code);
        if (!cancelled && code) setGeo({ code, country, city: data.city ?? null });
      } catch { /* geolocation is best-effort, leave geo null */ }
    })();
    return () => { cancelled = true; };
  }, []);

  // "Conferences near you": always three, chosen by src/lib/nearbyConferences.ts
  // (own country, then its neighbours, sub-region, continent, then anywhere;
  // conferences taking applications first). Before geo answers, and for a
  // crawler, this is the no-country answer, which the server rendered too, so
  // hydration never disagrees.
  const nearby = useMemo(() => {
    // Owner, 31 Oct 2026: nearest first, always. Within the visitor's country (then
    // neighbours, region, continent, anywhere) conferences on Gavelling come before
    // Gavelling listings (src/lib/nearbyConferences.ts rankNearbyMixed).
    const upcoming = conferences.filter(c => !isConcluded(c));
    return rankNearbyMixed(upcoming, geo?.code ?? null, isGavellingListing, NEAR_MAX);
  }, [conferences, geo]);
  const nearRowRef = useRef<HTMLDivElement>(null);
  const scrollNear = (dir: 1 | -1) => {
    const el = nearRowRef.current;
    if (el) el.scrollBy({ left: dir * Math.max(300, el.clientWidth * 0.8), behavior: 'smooth' });
  };

  const nearbySub = !geo?.country
    ? 'Coming up soon, on Gavelling first'
    : nearby.tier === 0
      ? `Coming up in ${geo.country}, then nearby`
      : `Nothing in ${geo.country} yet. These are the nearest`;

  const goTo = (slug: string) => router.push(`/conferences/${slug}`);

  return (
    <div style={{ backgroundColor: CREAM, minHeight: '100vh', position: 'relative' }}>
      {spotPreview.preview && <SpotlightPreviewBar placement="homepage" preview={spotPreview.preview} onClose={spotPreview.close} />}
      <style>{`
        .sf-near-row { scrollbar-width: none; -webkit-overflow-scrolling: touch; }
        .sf-near-row::-webkit-scrollbar, .sf-hero-rail::-webkit-scrollbar { display: none; }
        ${HOME_TOP_CSS}
        /* The hero. Phone: the photo card holds the words, the search hangs over its
           lower edge, the promoted conferences slide beneath it. */
        .sf-hero { position: relative; font-family: ${SANS}; }
        .sf-hero-photo { position: absolute; left: 8px; right: 8px; top: 8px; height: 352px; border-radius: 28px; overflow: hidden; background: #111; }
        .sf-hero-body { position: relative; }
        .sf-hero-copy { padding: 98px 26px 0; height: 322px; box-sizing: border-box; }
        .sf-hero h1 { margin: 0; font-weight: 800; font-size: clamp(46px, 14.4vw, 62px); line-height: 1.03; letter-spacing: -0.035em; color: #FFFFFF; }
        .sf-hero-lead { display: none; margin: 14px 0 0; color: #FFFFFF; font-size: 16px; font-weight: 600; line-height: 1.4; max-width: 300px; }
        .sf-hero-lead.is-phone { display: block; }
        .sf-hero-go { display: none; }
        .sf-hero-rail { display: flex; gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding-left: 16px; scrollbar-width: none; padding: 92px 16px 22px; }
        .sf-hero-rail > * { flex: 0 0 300px; scroll-snap-align: start; }
        .sf-hero-rail .ht-prom { width: 100%; }
        .sf-find { position: absolute; left: 16px; right: 16px; top: 322px; }
        .sf-top { display: flex; flex-direction: column; padding-bottom: 40px; }
        .sf-top-mun { order: -1; }
        @media (min-width: 1024px) {
          .sf-hero { --u: clamp(0.72px, calc(100vw / 1440), 1.34px); padding: 10px 16px 0; }
          .sf-hero-photo { left: 16px; right: 16px; top: 10px; bottom: 0; height: auto; border-radius: 32px; }
          .sf-hero-body { display: flex; align-items: stretch; justify-content: space-between; gap: 40px; height: calc(100svh - 26px); min-height: 600px; max-height: calc(850 * var(--u)); padding: 92px 28px 22px calc(48 * var(--u)); box-sizing: border-box; }
          .sf-hero-copy { padding: 0 0 24px; height: auto; display: flex; flex-direction: column; justify-content: center; }
          .sf-hero h1 { font-size: min(calc(118 * var(--u)), 17svh); line-height: 1.02; letter-spacing: -0.037em; }
          .sf-hero-lead { display: block; margin-top: 24px; max-width: calc(560 * var(--u)); font-size: clamp(18px, calc(21 * var(--u)), 27px); font-weight: 500; line-height: 1.45; }
          .sf-hero-lead.is-phone { display: none; }
          .sf-hero-go { display: flex; align-items: center; gap: 26px; margin-top: 36px; }
          .sf-hero-link { color: #FFFFFF; font-size: 17px; font-weight: 700; text-decoration: underline; text-underline-offset: 5px; border-radius: 6px; padding: 10px 2px; }
          .sf-hero-link:hover { color: ${PALE_GOLD}; }
          .sf-hero-link:focus { outline: none; }
          .sf-hero-link:focus-visible { outline: 2px solid ${PALE_GOLD}; outline-offset: 3px; }
          .sf-hero-rail { flex: 0 0 auto; width: calc(356 * var(--u)); flex-direction: column; gap: 14px; overflow: visible; padding: 0; }
          .sf-hero-rail > * { flex: 1 1 0; min-height: 0; }
          .sf-find { display: none; }
          .sf-top { padding-bottom: 24px; }
          .sf-top-mun { order: 0; }
          .sf-top-run { margin-top: 20px; }
        }
      `}</style>

      <div className="relative z-10">
        {/* ── The hero: the photo as one rounded card, two buttons, the promoted
            conferences (Peter's Round 4 drawing, 22 Dec 2026). The search lives in
            Explore; a phone keeps a small one that opens it. */}
        <section className="sf-hero">
          <div className="sf-hero-photo" aria-hidden="true">
            <Image src="/landing/podium-speaker.webp" alt="" fill priority sizes="100vw" style={{ objectFit: 'cover', objectPosition: 'center 24%' }} />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(8,18,13,0.72), rgba(8,18,13,0.40) 55%, rgba(8,18,13,0.45)), linear-gradient(180deg, rgba(8,18,13,0.45), rgba(8,18,13,0) 20%)' }} />
          </div>

          <SiteNav overlay drop={10} />

          <div className="sf-hero-body">
            <div className="sf-hero-copy">
              <h1>Go where<br />the <GoldWord tone="dark">debate</GoldWord> is</h1>
              <p className="sf-hero-lead">Real conferences, real committee rooms, from London to San Salvador. Pick your weekend</p>
              <p className="sf-hero-lead is-phone">
                {stats?.total_conferences && stats?.countries
                  ? `${stats.total_conferences.toLocaleString('en-US')} conferences in ${stats.countries} countries. Pick your weekend`
                  : 'Real conferences, real committee rooms. Pick your weekend'}
              </p>
              <div className="sf-hero-go">
                <CrispButton size={58} href="/conferences/explore">Explore conferences</CrispButton>
                <Link href="/join" className="sf-hero-link">Join with a code</Link>
              </div>
            </div>

            {upcomingTrio.length > 0 && (
              <aside className="sf-hero-rail" aria-label="Conferences coming up">
                {upcomingTrio.map(({ conf: c, spotlight, bookingId }, i) => (
                  <PreviewHint key={c.id} text={PREVIEW_CLICK_HINT} style={{ display: 'flex' }} disabled={c.id !== previewId}>
                    <PromotedCard
                      conf={c}
                      promoted={spotlight}
                      applied={appliedIds.has(c.id)}
                      member={memberIds.has(c.id)}
                      priority={i === 0}
                      onOpen={() => {
                        // The previewed card does nothing; no click is recorded during a preview.
                        if (c.id === previewId) return false;
                        if (spotlight && !previewing) recordSpotlightClick(bookingId);
                      }}
                    />
                  </PreviewHint>
                ))}
              </aside>
            )}
          </div>
          <PhoneSearch />
        </section>

        {/* Chairing today?, MUNillion, Running a conference? (HomeTop.tsx). On a
            phone MUNillion comes first, right under the promoted conferences. */}
        <div className="ht sf-top">
          <div className="sf-top-chair"><ChairingSection /></div>
          <div className="sf-top-mun"><MunillionBanner /></div>
          <div className="sf-top-run"><RunningSection /></div>
        </div>

        {/* ── The circuit in numbers, a slim bar right under Run the room (owner, 25 Sep 2026):
            three plain figures, no cards, no chrome. Real data from the board. */}
        <section
          className="px-6 md:px-14"
          style={{ backgroundColor: CREAM, paddingTop: '8px', paddingBottom: '36px' }}
        >
          <div className="mx-auto flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-0" style={{ maxWidth: '960px', borderTop: '1px solid #E6DECB', paddingTop: '22px' }}>
            {[
              // Conferences and countries are now real platform totals from
              // public_conference_stats — every conference on Gavelling, not
              // only the published ones these cards are drawn from. The
              // delegates figure keeps its display-only launch offset.
              { n: stats?.total_conferences ?? (conferences.length || null), label: 'conferences' },
              { n: conferences.reduce((s, c) => s + (isGavellingListing(c) ? 0 : Math.min(20000, c.expected_delegates || 0)), 0) + 20000, label: 'delegates' },
              { n: stats?.countries ?? (new Set(conferences.map(c => c.country)).size || null), label: 'countries' },
            ].map((stat, i) => (
              <div
                key={stat.label}
                className={`flex items-baseline justify-center gap-2 sm:px-8 md:px-12 ${i > 0 ? 'sm:border-l sm:border-[#DDD4C0]' : ''}`}
              >
                <span
                  style={{
                    fontFamily: SANS, fontWeight: 800, fontVariantNumeric: 'tabular-nums',
                    fontSize: 'clamp(26px, 2.4vw, 38px)', lineHeight: 1, color: FOREST, letterSpacing: '-0.02em',
                  }}
                >
                  {/* Null while both the RPC and the card fetch are still in
                      flight; a dash holds the space instead of a false zero. */}
                  {stat.n === null ? '…' : stat.n.toLocaleString()}
                </span>
                {/* The word beside the number (owner's taste board: "big number,
                    word beside", 25 Sep 2026), not an uppercase gold label under it. */}
                <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 'clamp(14px, 1vw, 16px)', color: INK }}>
                  {stat.label}
                </span>
              </div>
            ))}
          </div>
        </section>


        {/* ── The Job Board, up to 6 compact cards, directly above Learn MUN
            (owner, 19 Oct 2026). Renders nothing when there are no cards. */}
        <JobBoardSection jobs={jobs} />

        {/* ── Learn MUN, the guides from the blog, on white. Third on the
            page by the owner's instruction (25 Sep 2026). ─────────────────── */}
        <LearnMunSection guides={guides} />

        {/* ── The role carousel, cream ──────────────────────────
            The photo carousel is back (recovered from the pre-neumorphic
            build): center-focus slides, dimmed side-peek neighbors, circular
            arrows, keyboard + drag support. Each slide leads with the ROLE
            as a huge Outfit-900 uppercase wordmark over the photo, with the
            short supporting line and the same links beneath. */}
        <section
          className="px-6 md:px-14"
          style={{ backgroundColor: CREAM, paddingTop: 'clamp(40px, 4vw, 64px)', paddingBottom: 'clamp(32px, 3vw, 48px)' }}
        >
          <h2
            style={{
              fontFamily: SANS,
              fontWeight: 900,
              fontSize: 'clamp(24px, 2.4vw, 38px)',
              letterSpacing: '-0.015em',
              color: INK,
              margin: '0 0 clamp(20px, 2vw, 30px) 0',
              textAlign: 'center',
            }}
          >
            One platform, every role
          </h2>
          <RoleCarousel slides={ROLE_SLIDES} />
        </section>

        {/* The job board ("Opportunities beyond delegating") was here. Removed
            24 Sep 2026 until the job board launches (owner: "we might readd
            later"). The Job Board now lives at /jobs; its old figures read
            (fetchJobStats) is gone with the legacy job tables. The
            "Conferences on Gavelling" logo row that sat above it was removed
            for good the same day. */}

        {/* ── Conferences near you (src/lib/nearbyConferences.ts): a slim scrolling row, conferences
            on Gavelling first, then Gavelling listings (owner, 31 Oct 2026) ── */}
        {nearby.picks.length > 0 && (
          <section
            className="relative px-6 md:px-14"
            aria-labelledby="sf-near-heading"
            style={{ backgroundColor: IVORY, paddingTop: 'clamp(28px, 3vw, 44px)', paddingBottom: 'clamp(28px, 3vw, 44px)' }}
          >
            <div className="mx-auto" style={{ maxWidth: '1320px' }}>
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                <div>
                  <p className="flex items-center gap-2" style={{ fontFamily: SANS, fontWeight: 700, fontSize: '12px', letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD, margin: '0 0 8px 0' }}>
                    <MapPin size={13} strokeWidth={2.25} aria-hidden="true" /> Near you
                  </p>
                  <h2
                    id="sf-near-heading"
                    style={{ fontFamily: SANS, fontWeight: 900, fontSize: 'clamp(24px, 2.4vw, 38px)', letterSpacing: '-0.015em', color: INK, margin: '0 0 4px 0', textWrap: 'balance' }}
                  >
                    Conferences near you
                  </h2>
                  <p aria-live="polite" style={{ fontFamily: SANS, fontSize: 'clamp(15px, 1.05vw, 18px)', lineHeight: 1.6, color: INK_55, margin: 0 }}>
                    {nearbySub}
                  </p>
                </div>
                <div className="flex items-center gap-3 self-start sm:self-auto">
                  <Link
                    href="/conferences/explore"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                    style={{ fontFamily: SANS, fontSize: '14px', fontWeight: 800, color: FOREST, textDecoration: 'underline', textUnderlineOffset: '4px', textDecorationThickness: '1.5px', whiteSpace: 'nowrap' }}
                  >
                    See every conference
                  </Link>
                  {nearby.picks.length > 3 && (
                    <span className="hidden md:inline-flex items-center gap-2">
                      <CarouselArrow direction="left" onClick={() => scrollNear(-1)} label="Previous conferences" />
                      <CarouselArrow direction="right" onClick={() => scrollNear(1)} label="More conferences" />
                    </span>
                  )}
                </div>
              </div>
              <div
                ref={nearRowRef}
                className="sf-near-row flex gap-4 overflow-x-auto -mx-6 px-6 md:-mx-14 md:px-14"
                style={{ marginTop: '14px', paddingTop: '6px', paddingBottom: '18px', scrollSnapType: 'x mandatory', scrollPaddingLeft: '24px' }}
              >
                {nearby.picks.map(c => (
                  <div key={c.id} className="flex-shrink-0 w-[272px] md:w-[300px]" style={{ scrollSnapAlign: 'start' }}>
                    <ConferenceCard
                      conf={c}
                      variant="listing"
                      applied={appliedIds.has(c.id)}
                      member={memberIds.has(c.id)}
                      hovered={hoveredId === c.id}
                      onHover={() => setHoveredId(c.id)}
                      onLeave={() => setHoveredId(null)}
                      onClick={() => goTo(c.slug)}
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── "What is Model UN?" (the SEO explainer, text unchanged) beside
            "What is Gavelling?", the last thing before the footer (owner,
            25 Sep 2026) ────────────────────────────────────────────────── */}
        <AboutCards />

        <SiteFooter />
      </div>
    </div>
  );
}

// ── Local pieces ─────────────────────────────────────────────────────────────


/** The phone's search, over the hero's lower edge: it opens Explore with what was typed. */
function PhoneSearch() {
  const router = useRouter();
  const [q, setQ] = useState('');
  return (
    <form
      role="search"
      className="sf-find flex items-center"
      onSubmit={(e) => { e.preventDefault(); router.push(q.trim() ? `/conferences/explore?search=${encodeURIComponent(q.trim())}` : '/conferences/explore'); }}
      style={{ height: 72, borderRadius: 36, background: '#FFFFFF', padding: '0 9px 0 26px', boxShadow: '0 1px 2px rgba(27,56,40,0.10), 0 12px 28px rgba(27,56,40,0.16)' }}
    >
      <label className="flex-1 min-w-0" style={{ fontSize: 14, fontWeight: 800, color: INK, lineHeight: 1.3 }}>
        Where
        <input
          type="text" name="gv-home-q" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
          value={q} onChange={(e) => setQ(e.target.value)} placeholder="Conference or city"
          className="block w-full focus:outline-none placeholder:text-[#5C5248] placeholder:opacity-100"
          style={{ border: 0, background: 'none', padding: 0, fontFamily: SANS, fontSize: 17, fontWeight: 500, color: INK }}
        />
      </label>
      <button type="submit" aria-label="Search conferences" className="inline-flex flex-shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ width: 54, height: 54, border: 0, background: PALE_GOLD, color: INK }}>
        <Search size={21} strokeWidth={2.5} aria-hidden />
      </button>
    </form>
  );
}

/**
 * The role carousel, Aceternity-style center-focus carousel,
 * recovered from the pre-neumorphic build: large center slide, dimmed/scaled
 * side-peek neighbors, circular prev/next arrows below, keyboard + touch/drag
 * support, loops in both directions. Evolved so each slide leads with the
 * ROLE as a huge Outfit-900 uppercase wordmark over the photo.
 */
const DRAG_THRESHOLD = 60;
const VELOCITY_THRESHOLD = 400;

function RoleCarousel({ slides }: { slides: RoleSlide[] }) {
  // Always starts on the first slide (no Date, no random), so the server
  // render and the first client render agree.
  const [active, setActive] = useState(0);
  const total = slides.length;
  // Until hydration only the active slide is drawn (27 Sep 2026: on a first
  // load two slides were painted on top of each other, SECRETARIAT over
  // DELEGATES, because the side slides were in the page before their offset
  // and opacity were applied). Once mounted, the neighbours join already in
  // place (initial={false} below), with no animation from the centre.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const goToSlide = useCallback((i: number) => setActive(((i % total) + total) % total), [total]);
  const next = useCallback(() => goToSlide(active + 1), [active, goToSlide]);
  const prev = useCallback(() => goToSlide(active - 1), [active, goToSlide]);

  // Signed distance from the active slide, wrapped to the shortest direction.
  const getOffset = (i: number) => {
    let diff = i - active;
    if (diff > total / 2) diff -= total;
    else if (diff < -total / 2) diff += total;
    return diff;
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
  };

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -DRAG_THRESHOLD || info.velocity.x < -VELOCITY_THRESHOLD) next();
    else if (info.offset.x > DRAG_THRESHOLD || info.velocity.x > VELOCITY_THRESHOLD) prev();
  };

  if (total === 0) return null;

  return (
    <div>
      <div
        role="region"
        aria-roledescription="carousel"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="relative w-full outline-none"
        style={{ height: 'clamp(340px, 34vw, 420px)', overflowX: 'clip' }}
      >
        {slides.map((slide, i) => {
          const offset = getOffset(i);
          if (Math.abs(offset) > 2) return null;
          const isActive = offset === 0;
          if (!mounted && !isActive) return null;

          return (
            <motion.div
              key={slide.role}
              className="absolute inset-y-0 left-1/2 rounded-[30px] overflow-hidden select-none"
              style={{
                width: 'min(540px, 82vw)',
                marginLeft: 'calc(min(540px, 82vw) / -2)',
                boxShadow: isActive
                  ? '0 32px 70px rgba(15,26,19,0.38), 0 0 0 1px rgba(250,248,243,0.14)'
                  : '0 18px 40px rgba(15,26,19,0.22), 0 0 0 1px rgba(250,248,243,0.10)',
                cursor: isActive ? 'grab' : 'pointer',
                // A slide two places away is fully transparent anyway; hide it
                // outright so it can never show part-way through a transition.
                visibility: Math.abs(offset) > 1 ? 'hidden' : 'visible',
              }}
              initial={false}
              animate={{
                x: `${offset * 78}%`,
                scale: isActive ? 1 : 0.82,
                opacity: Math.abs(offset) > 1 ? 0 : isActive ? 1 : 0.5,
                zIndex: 10 - Math.abs(offset),
              }}
              transition={{ type: 'spring', stiffness: 300, damping: 32 }}
              drag={isActive ? 'x' : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.15}
              onDragEnd={isActive ? handleDragEnd : undefined}
              onClick={() => { if (!isActive) goToSlide(i); }}
              aria-hidden={!isActive}
            >
              {/* loading="eager": mounted slides sit off-viewport (translated
                  ±78/156%), so the default lazy loading never fetched them —
                  every arrow click then waited on a fresh image download+decode.
                  Eagerly loading the (small, webp) slide images makes switching
                  instant. */}
              <Image
                src={slide.image}
                alt={slide.imageAlt}
                fill
                loading="eager"
                sizes="(min-width: 768px) 540px, 82vw"
                style={{ objectFit: 'cover' }}
                draggable={false}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to bottom, rgba(11,20,15,0.10) 0%, rgba(11,20,15,0.18) 34%, rgba(9,17,13,0.74) 70%, rgba(8,15,11,0.94) 100%)',
                }}
              />

              <div className="relative z-10 flex flex-col justify-end h-full p-7 sm:p-9">
                {/* The ROLE, the dominant element on the slide. */}
                <h3
                  style={{
                    fontFamily: SANS,
                    fontWeight: 900,
                    fontSize: 'clamp(30px, 5vw, 56px)',
                    lineHeight: 0.98,
                    letterSpacing: '0.01em',
                    textTransform: 'uppercase',
                    color: CREAM,
                    margin: 0,
                  }}
                >
                  {slide.role}
                </h3>
                <p
                  style={{
                    fontFamily: SANS, fontSize: 'clamp(13.5px, 1vw, 16px)', lineHeight: 1.6,
                    color: 'rgba(250,248,243,0.86)', margin: '12px 0 0 0', maxWidth: '480px',
                  }}
                >
                  {slide.blurb}
                </p>

                <div className="flex flex-wrap items-center gap-3" style={{ marginTop: '22px' }}>
                  <Link
                    href={slide.primary.href}
                    onClick={(e) => e.stopPropagation()}
                    tabIndex={isActive ? 0 : -1}
                    style={{
                      fontFamily: SANS, fontWeight: 700, fontSize: '15px',
                      color: '#14100B', backgroundColor: PALE_GOLD, padding: '13px 22px', borderRadius: '12px',
                      textDecoration: 'none', boxShadow: '0 10px 26px rgba(0,0,0,0.3)',
                      transition: 'transform 160ms ease, background-color 160ms ease',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.backgroundColor = '#F3E3A1'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.backgroundColor = PALE_GOLD; }}
                  >
                    {slide.primary.label}
                  </Link>
                  {slide.secondary && (
                    <Link
                      href={slide.secondary.href}
                      onClick={(e) => e.stopPropagation()}
                      tabIndex={isActive ? 0 : -1}
                      style={{
                        fontFamily: SANS, fontWeight: 700, fontSize: '15px',
                        color: CREAM, backgroundColor: 'transparent', padding: '12px 21px', borderRadius: '12px',
                        textDecoration: 'none', border: '1.5px solid rgba(250,248,243,0.55)',
                        transition: 'background-color 160ms ease, border-color 160ms ease',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(250,248,243,0.12)'; e.currentTarget.style.borderColor = 'rgba(250,248,243,0.85)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.borderColor = 'rgba(250,248,243,0.55)'; }}
                    >
                      {slide.secondary.label}
                    </Link>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="flex items-center justify-center gap-4 mt-4">
        <CarouselArrow direction="left" onClick={prev} label="Previous slide" />
        <CarouselArrow direction="right" onClick={next} label="Next slide" />
      </div>
    </div>
  );
}

function CarouselArrow({
  direction, onClick, label,
}: {
  direction: 'left' | 'right';
  onClick: () => void;
  label: string;
}) {
  const Icon = direction === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="inline-flex items-center justify-center rounded-full"
      style={{
        width: '48px', height: '48px', backgroundColor: CREAM,
        border: '1.5px solid rgba(27,56,40,0.18)', color: FOREST,
        boxShadow: '0 8px 22px rgba(27,56,40,0.14)',
        transition: 'background-color 160ms ease, transform 160ms ease',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = FOREST; e.currentTarget.style.color = PALE_GOLD; e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = CREAM; e.currentTarget.style.color = FOREST; e.currentTarget.style.transform = 'translateY(0)'; }}
    >
      <Icon size={20} strokeWidth={2.25} />
    </button>
  );
}
