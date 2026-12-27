'use client';

// ─────────────────────────────────────────────────────────────────────────────
// V1 · "Stagefront", the full composition (owner-approved evolution, restructured).
//
// Composition, top to bottom (Peter's Round 4, 22 Dec 2026):
//   1. Hero: the photo fills the screen, two buttons, up to three promoted conferences
//   2. "Chairing today?"        (HomeTop.tsx)
//   3. MUNillion, today's game  (HomeTop.tsx; on a phone it comes before 2)
//   4. "Running a conference?"  (HomeTop.tsx)
//   5. The wall of what is on (HomeWall.tsx, 23 Dec 2026)
//   6. The one site footer (src/components/SiteFooter.tsx)
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
// Hover, tap or focus prefetch, never on sight (Vercel cost, 3 Dec 2026).
import Link from '@/app/conferences/IntentLink';
import Image from 'next/image';
import { Search } from 'lucide-react';
import SiteNav from '@/components/SiteNav';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { UN_COUNTRIES } from '@/lib/countries';
import { rankNearbyMixed } from '@/lib/nearbyConferences';
import SiteFooter from '@/components/SiteFooter';
import { GoldWord } from '@/components/BrandHeading';
import {
  LabConference,
  PALE_GOLD, SANS,
  isConcluded,
} from './shared';
import { recordSpotlightClick, recordSpotlightView, type FeaturedRow } from '@/lib/spotlight';
import { PREVIEW_CLICK_HINT, PreviewHint, SpotlightPreviewBar, previewFeaturedRow, useSpotlightPreview } from '@/lib/spotlightPreview';
import HomeWall, { type HomeGuide } from './HomeWall';
import { ChairingSection, HOME_TOP_CSS, MunillionBanner, PromotedCard, RunningSection } from './HomeTop';
import CrispButton from '@/components/CrispButton';
import type { JobCard as JobCardData } from '@/lib/jobBoard';
import { isGavellingListing } from '@/lib/listings';

// Ink-on-cream tokens for the light slabs.
const INK = '#1C1410';
/** How many of the nearest the wall may choose from (it needs three with a photo). */
const NEAR_MAX = 24;
/** A conference on the wall starts at least this far ahead, so there is still time to go. */
const wallFrom = () => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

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
  spotlights = [],
}: {
  conferences: LabConference[];
  /** featured_conferences('homepage'): the hero's "up next" rail. */
  featured?: FeaturedRow[];
  counts: { conferences: number; countries: number; delegates: number };
  spotlights?: { id: string; booking: string | null }[];
  /** Platform-wide totals (all conferences, not just the published ones the
   *  cards are drawn from). Null until the RPC lands. */
  stats?: { total_conferences: number; published_conferences: number; countries: number } | null;
  /** The "Learn MUN" guides, picked from the blog manifest on the server. */
  guides?: HomeGuide[];
  /** job_homepage(): up to 6 job cards in the owner's order, read on the server. */
  jobs?: JobCardData[];
}) {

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
    // The wall is pictures, so each tile needs a good one of its own: a verified conference's banner
    // or the city photo of a listing, never our stock banners or one the top already shows. A real
    // place, a few days long, and far enough ahead to still go (Peter, 23 Dec 2026).
    const from = wallFrom();
    const onTop = new Set(featured.map(f => f.conference_id));
    const upcoming = conferences.filter(c => !c.dates_tbd && !!c.start_date && c.start_date >= from
      && c.format !== 'online' && (Date.parse(c.end_date ?? c.start_date) - Date.parse(c.start_date)) <= 10 * 86_400_000
      && (c.is_verified || isGavellingListing(c))
      && !!c.banner_url && !c.banner_url.includes('/banners/preset-') && !onTop.has(c.id));
    const near = rankNearbyMixed(upcoming, geo?.code ?? null, isGavellingListing, NEAR_MAX);
    // Among the nearest, booked Spotlights lead (Peter, 23 Dec 2026).
    const spot = (c: { id: string }) => spotlights.some(s => s.id === c.id);
    return { ...near, picks: [...near.picks.filter(spot), ...near.picks.filter(c => !spot(c))] };
  }, [conferences, featured, geo, spotlights]);

  return (
    <div style={{ backgroundColor: '#E9E1D1', minHeight: '100vh', position: 'relative' }}>
      {spotPreview.preview && <SpotlightPreviewBar placement="homepage" preview={spotPreview.preview} onClose={spotPreview.close} />}
      <style>{`
        .sf-hero-rail::-webkit-scrollbar { display: none; }
        ${HOME_TOP_CSS}
        /* The hero. Phone: the photo card holds the words, the search hangs over its
           lower edge, the promoted conferences slide beneath it. */
        .sf-hero { position: relative; font-family: ${SANS}; }
        .sf-hero-photo { position: absolute; left: 0; right: 0; top: 0; height: 360px; overflow: hidden; background: #111; }
        .sf-hero-body { position: relative; }
        .sf-hero-copy { padding: 98px 26px 0; height: 322px; box-sizing: border-box; }
        .sf-hero h1 { margin: 0; font-weight: 800; font-size: clamp(46px, 14.4vw, 62px); line-height: 1.03; letter-spacing: -0.035em; color: #FFFFFF; }
        .sf-hero-lead { display: none; margin: 14px 0 0; color: #FFFFFF; font-size: 16px; font-weight: 600; line-height: 1.4; max-width: 300px; }
        .sf-hero-lead.is-phone { display: block; }
        .sf-hero-go { display: none; }
        .sf-hero-rail { display: flex; gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding-left: 16px; scrollbar-width: none; padding: 92px 16px 22px; }
        .sf-hero-rail > * { flex: 0 0 300px; scroll-snap-align: start; }
        .sf-hero-rail .ht-prom { width: 100%; }
        .sf-hero-fade { display: none; }
        .sf-find { position: absolute; left: 16px; right: 16px; top: 322px; }
        .sf-top { display: flex; flex-direction: column; padding-bottom: 40px; }
        .sf-top-mun { order: -1; }
        @media (min-width: 1024px) {
          .sf-hero { --u: clamp(0.72px, calc(100vw / 1440), 1.34px); padding: 0; }
          .sf-hero-photo { bottom: 0; height: auto; }
          .sf-hero-body { display: flex; align-items: stretch; justify-content: space-between; gap: 40px; height: 100svh; min-height: 560px; padding: 88px 56px 64px 56px; box-sizing: border-box; }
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
          /* The hero is exactly one screen on every size; the page's own cream fades in at its foot,
             so people see there is more below (Christian, 27 Dec 2026). */
          .sf-hero-fade { display: block; position: absolute; left: 0; right: 0; bottom: 0; height: 96px; background: linear-gradient(rgba(233,225,209,0), rgba(233,225,209,0.5) 62%, #E9E1D1); }
          .sf-top { padding-bottom: 24px; }
          .sf-top-mun { order: 0; }
          .sf-top-run { margin-top: 20px; }
        }
      `}</style>

      <div className="relative z-10">
        {/* ── The hero: the photo from edge to edge (Peter, 23 Dec 2026), two buttons, the promoted
            conferences (Peter's Round 4 drawing, 22 Dec 2026). The search lives in
            Explore; a phone keeps a small one that opens it. */}
        <section className="sf-hero">
          <div className="sf-hero-photo" aria-hidden="true">
            <Image src="/landing/podium-speaker.webp" alt="" fill priority sizes="100vw" style={{ objectFit: 'cover', objectPosition: 'center 24%' }} />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(8,18,13,0.72), rgba(8,18,13,0.40) 55%, rgba(8,18,13,0.45)), linear-gradient(180deg, rgba(8,18,13,0.45), rgba(8,18,13,0) 20%)' }} />
            <div className="sf-hero-fade" />
          </div>

          <SiteNav overlay />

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
                <CrispButton size={58} href="/explore">Explore conferences</CrispButton>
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

        {/* ── The wall of what is on (Peter's pick, 23 Dec 2026): everything below the first three
            sections. Spotlights near the visitor lead the conference tiles. ── */}
        <HomeWall
          near={nearby.picks}
          jobs={jobs}
          guides={guides}
          onOpenConference={(id) => { recordSpotlightClick(spotlights.find(s => s.id === id)?.booking); }}
        />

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
      onSubmit={(e) => { e.preventDefault(); router.push(q.trim() ? `/explore/conferences?search=${encodeURIComponent(q.trim())}` : '/explore/conferences'); }}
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
