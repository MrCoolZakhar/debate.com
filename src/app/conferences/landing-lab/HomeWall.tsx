'use client';

// The lower half of the homepage (Peter's pick, 23 Dec 2026): one wall of what is on.
// Conferences near the visitor, an open role, today's guide, the premium guide, this month's
// update and the MUN CV, each a tile with its own picture. It took the place of the numbers
// strip, the Job Board band, Learn MUN, the role carousel, the near-you row and the two
// "What is" cards. Every tile is one link, and all of it is in the server's HTML.

import { useMemo } from 'react';
import Image from 'next/image';
import IntentLink from '@/app/conferences/IntentLink';
import AwardMedal from '@/components/AwardMedal';
import { PHOTOS, type PhotoId } from '@/components/blog/photos';
import { CircleFlag } from '@/components/CircleFlag';
import CrispButton from '@/components/CrispButton';
import { LogoDisc } from '@/components/LogoDisc';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import type { JobCard } from '@/lib/jobBoard';
import { conferenceImageSrc } from '@/lib/listingImage';
import { useGuideAccessMap } from '@/lib/useGuideAccess';
import { shortDates } from './HomeTop';
import { SANS, type LabConference } from './shared';

/** A guide as the homepage needs it, picked on the server from the blog manifest
 *  (src/app/page.tsx), so the client bundle never carries the manifest. */
export interface HomeGuide {
  slug: string;
  title: string;
  description: string;
  readingMinutes: number;
  photo?: PhotoId;
  /** A premium guide (Unlimited): links to /guides/<slug>. */
  premium?: boolean;
  /** Its cover photo. */
  cover?: string;
  /** This month's Gavelling Monthly update, with its picture. */
  update?: { label: string; image: string };
  /** The homepage's own words for a tile, when they differ from the post's. */
  homeTitle?: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Rome in March", "Online in May". The city is free text: only its first part is a place. */
function placeInMonth(c: LabConference): string {
  const raw = (c.city ?? '').split(/[,/(]/)[0].trim();
  const city = c.format === 'online' ? 'Online' : raw === raw.toUpperCase() || raw === raw.toLowerCase() ? raw.toLowerCase().replace(/(^|[\s-])\p{L}/gu, m => m.toUpperCase()) : raw;
  const month = !c.dates_tbd && c.start_date ? MONTHS[Number(c.start_date.slice(5, 7)) - 1] : null;
  const place = city || c.country;
  return month ? `${place} in ${month}` : place;
}

/** "How to Write a MUN Position Paper: Format, Tips" → the part before the colon. */
const shortTitle = (t: string) => (t.indexOf(':') > 0 ? t.slice(0, t.indexOf(':')) : t);

const NEEDS: Record<string, string> = { chair: 'chairs', secretariat: 'secretariat', staff: 'staff', press: 'press' };

function ConferenceTile({ c, area, big = false, onOpen }: { c: LabConference; area: string; big?: boolean; onOpen: (id: string) => void }) {
  const dates = shortDates(c);
  const name = conferenceAcronymLabel(c);
  return (
    <IntentLink href={`/conferences/${c.slug}`} onClick={() => onOpen(c.id)} className={`hw-t hw-pic ${big ? 'hw-big' : ''}`} style={{ gridArea: area }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={conferenceImageSrc(c, 'banner', c.banner_url) ?? ''} alt="" loading="lazy" decoding="async" className="hw-img" />
      <span className="hw-shade" />
      <span className="hw-foot">
        <LogoDisc src={conferenceImageSrc(c, 'logo', c.logo_url)} alt="" size={big ? 84 : 46} fallbackText={c.acronym.slice(0, 3).toUpperCase()} style={{ border: '3px solid #fff', boxSizing: 'border-box', flex: 'none' }} />
        <span style={{ minWidth: 0 }}>
          <b className="hw-place">{placeInMonth(c)}</b>
          <span className="hw-sub">{name}{dates && <span className="hw-dates">, {dates}</span>}</span>
        </span>
      </span>
    </IntentLink>
  );
}

export default function HomeWall({ conferences, near, countries, jobs, guides, onOpenConference }: {
  /** Every conference the page holds, for the flags. */
  conferences: LabConference[];
  /** The nearest first, Spotlights leading. */
  near: LabConference[];
  countries: number | null;
  jobs: JobCard[];
  guides: HomeGuide[];
  onOpenConference: (id: string) => void;
}) {
  // Three different cities and three different pictures.
  const picks = useMemo(() => {
    const seen = new Set<string>();
    return near.filter(c => {
      const src = conferenceImageSrc(c, 'banner', c.banner_url);
      const city = (c.city ?? '').trim().toLowerCase();
      if (!src || seen.has(src) || (city && seen.has(city))) return false;
      seen.add(src); if (city) seen.add(city);
      return true;
    }).slice(0, 3);
  }, [near]);
  const flags = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of conferences) if (c.country) n.set(c.country, (n.get(c.country) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).map(x => x[0]);
  }, [conferences]);
  const job = jobs.find(j => j.promoted) ?? jobs[0] ?? null;
  const jobAt = job?.conference.short || job?.conference.name || 'A conference';
  const guide = guides.find(g => !g.premium && !g.update) ?? null;
  const update = guides.find(g => g.update) ?? null;
  const premium = guides.find(g => g.premium) ?? null;
  const access = useGuideAccessMap(premium ? [premium.slug] : []);
  const owned = !!premium && !!access[premium.slug]?.can_read;

  return (
    <section className="hw" aria-label="What is on">
      <style>{CSS}</style>
      <div className="hw-grid">
        {picks[0] && <ConferenceTile c={picks[0]} area="a" big onOpen={onOpenConference} />}

        {job ? (
          <IntentLink href={`/jobs?listing=${encodeURIComponent(job.id)}`} className="hw-t hw-white" style={{ gridArea: 'b' }}>
            <span className="hw-in">
              <b className="hw-h">{jobAt} needs {NEEDS[job.role] ?? 'people'}</b>
              <span className="hw-u">See the role</span>
            </span>
            <LogoDisc src={job.conference.logo_url} alt="" size={150} fallbackText={jobAt.slice(0, 3).toUpperCase()} className="hw-joblogo" />
          </IntentLink>
        ) : (
          <IntentLink href="/jobs" className="hw-t hw-white" style={{ gridArea: 'b' }}>
            <span className="hw-in"><b className="hw-h">Want to chair?</b><span className="hw-u">See open roles</span></span>
          </IntentLink>
        )}

        <IntentLink href="/conferences/explore" className="hw-t hw-gold" style={{ gridArea: 'c' }}>
          <span className="hw-in">
            <b className="hw-num">{countries ?? ''}</b>
            <b className="hw-h2">countries on Gavelling</b>
            <span className="hw-flags">{flags.map(f => <CircleFlag key={f} country={f} size={38} decorative />)}</span>
            <span className="hw-u hw-low">See every conference</span>
          </span>
        </IntentLink>

        {guide && (
          <a href={`/blog/${guide.slug}`} className="hw-t hw-pic" style={{ gridArea: 'd' }}>
            {guide.photo && <Image src={PHOTOS[guide.photo].src} alt={PHOTOS[guide.photo].alt} fill sizes="(min-width: 1024px) 60vw, 100vw" loading="lazy" className="hw-img" />}
            <span className="hw-shade hw-deep" />
            {guide.photo && <span className="hw-credit">Photo: {PHOTOS[guide.photo].author}, {PHOTOS[guide.photo].license}</span>}
            <span className="hw-foot hw-col">
              <b className="hw-place">{shortTitle(guide.homeTitle ?? guide.title)}</b>
              <span className="hw-u" style={{ color: '#EED98A' }}>Read the guide</span>
            </span>
          </a>
        )}

        {picks[1] && <ConferenceTile c={picks[1]} area="e" onOpen={onOpenConference} />}

        {premium && (
          <a href={`/guides/${premium.slug}`} className="hw-t hw-white hw-wide" style={{ gridArea: 's' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={premium.slug === 'sponsorship-playbook' ? '/onboarding/handshake-01.webp' : premium.cover ?? '/landing/organiser-desk.webp'} alt="" loading="lazy" className="hw-cut" />
            <span className="hw-in hw-half">
              <b className="hw-h">{premium.homeTitle ?? premium.title}</b>
              <span className="hw-go">{owned ? 'Read the guide' : 'Unlock the guide'}</span>
            </span>
          </a>
        )}

        <IntentLink href="/account/cv" className="hw-t hw-white" style={{ gridArea: 'f' }}>
          <span className="hw-in">
            <AwardMedal size={76} />
            <b className="hw-h" style={{ marginTop: 10 }}>Won something?</b>
            <span className="hw-u">Add it to your CV</span>
          </span>
        </IntentLink>

        {picks[2] && <ConferenceTile c={picks[2]} area="g" onOpen={onOpenConference} />}

        {update?.update && (
          <a href={`/blog/${update.slug}`} className="hw-t hw-forest hw-wide" style={{ gridArea: 'u' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={update.update.image} alt="" loading="lazy" decoding="async" className="hw-cut" />
            <span className="hw-in hw-half">
              <b className="hw-h">New on Gavelling</b>
              <span className="hw-u">{update.update.label}</span>
            </span>
          </a>
        )}

        <IntentLink href="/blog/mun-for-beginners" className="hw-t hw-white" style={{ gridArea: 'n' }}>
          <span className="hw-in">
            <h2 className="hw-h">What is Model United Nations?</h2>
            <span className="hw-p">Students play countries, debate the world&rsquo;s problems and write a resolution together. No experience needed</span>
            <span className="hw-u">Your first conference</span>
          </span>
        </IntentLink>
      </div>
      <div className="hw-all"><CrispButton tone="line" size={52} href="/conferences/explore">See every conference</CrispButton></div>
    </section>
  );
}

const CSS = `
.hw{padding:18px 8px 44px;font-family:${SANS};color:#1C1410}
.hw-grid{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(186px,auto);grid-template-areas:"a a" "a a" "b c" "d e" "d g" "s s" "f n" "u u"}
.hw-t{position:relative;display:block;overflow:hidden;border-radius:20px;color:inherit;text-decoration:none;box-shadow:0 1px 2px rgba(90,67,32,.08),0 14px 30px -18px rgba(90,67,32,.4)}
.hw-t:focus{outline:none}.hw-t:focus-visible{outline:3px solid #1B3828;outline-offset:3px}
.hw-white{background:#fff}.hw-gold{background:#EED98A}
.hw-forest{background:#1B3828;color:#fff}
.hw-pic{background:#1B3828;color:#fff}
.hw-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform 700ms cubic-bezier(.22,1,.36,1)}
.hw-pic:hover .hw-img{transform:scale(1.04)}
.hw-shade{position:absolute;inset:0;background:linear-gradient(rgba(8,18,13,0) 38%,rgba(8,18,13,.84))}
.hw-big .hw-shade{background:linear-gradient(rgba(8,18,13,0) 30%,rgba(8,18,13,.9) 88%)}
.hw-deep{background:linear-gradient(rgba(8,18,13,.05) 25%,rgba(8,18,13,.88) 82%)}
.hw-foot{position:absolute;left:14px;right:12px;bottom:14px;display:flex;align-items:center;gap:12px}
.hw-credit{position:absolute;right:12px;left:12px;top:9px;text-align:right;font-size:10.5px;line-height:1.3;color:rgba(255,255,255,.9);text-shadow:0 1px 3px rgba(0,0,0,.7)}
.hw-col{flex-direction:column;align-items:flex-start;gap:8px}
.hw-place{display:block;font-size:19px;font-weight:800;letter-spacing:-.025em;line-height:1.1;overflow-wrap:anywhere;text-wrap:balance}
.hw-sub{display:block;margin-top:4px;font-size:14px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}
.hw-t:not(.hw-big) .hw-dates{display:none}
.hw-t:not(.hw-big) .hw-foot:not(.hw-col){flex-direction:column;align-items:flex-start;gap:8px}
.hw-big .hw-place{font-size:30px;letter-spacing:-.035em}.hw-big .hw-sub{font-size:16px}
.hw-in{position:relative;display:flex;flex-direction:column;align-items:flex-start;padding:16px;height:100%;box-sizing:border-box}
.hw-h{margin:0;font-size:18px;font-weight:800;letter-spacing:-.02em;line-height:1.18;overflow-wrap:anywhere;text-wrap:balance}
.hw-h2{font-size:16px;font-weight:700;line-height:1.2;margin-top:2px}
.hw-p{margin-top:8px;font-size:14px;line-height:1.45;color:#5C5248}
.hw-u{margin-top:9px;font-size:15px;font-weight:700;text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:2px}
.hw-col .hw-u{margin-top:0}
.hw-low{display:none}
.hw-num{font-size:52px;font-weight:900;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}
.hw-flags{display:flex;margin-top:14px}
.hw-flags>*{margin-left:-14px;box-shadow:0 0 0 2px #EED98A;border-radius:50%}.hw-flags>*:first-child{margin-left:0}
.hw-joblogo{position:absolute!important;right:-22px;bottom:-26px;transform:scale(.66);transform-origin:100% 100%}
.hw-half{width:60%}
.hw-cut{position:absolute;right:0;top:0;width:44%;height:100%;object-fit:cover;clip-path:polygon(18% 0,100% 0,100% 100%,0 100%)}
.hw-go{margin-top:14px;display:inline-flex;align-items:center;height:46px;padding:0 18px;border-radius:13px;background:#EED98A;font-size:15.5px;font-weight:700;white-space:nowrap;box-shadow:inset 0 1px 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(120,88,10,.22),0 1px 2px rgba(90,66,10,.28)}
.hw-all{display:flex;justify-content:center;margin-top:22px}
@media (min-width:1024px){
  .hw{padding:32px 16px 64px}
  .hw-grid{gap:16px;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:minmax(clamp(236px,19.6vw,340px),auto);grid-template-areas:"a a b d" "a a c d" "e s s f" "g u u n"}
  .hw-t{border-radius:24px}
  .hw-in{padding:26px}
  .hw-foot{left:26px;right:22px;bottom:24px;gap:18px}
  .hw-place{font-size:clamp(23px,1.95vw,32px)}.hw-sub{font-size:16px}
  .hw-big .hw-place{font-size:clamp(38px,3.3vw,58px)}.hw-big .hw-sub{font-size:19px;margin-top:6px}
  .hw-h{font-size:clamp(22px,1.8vw,30px)}
  .hw-h2{font-size:clamp(19px,1.55vw,25px)}
  .hw-p{font-size:clamp(15px,1.15vw,18px)}
  .hw-u{font-size:16px;margin-top:12px}
  .hw-num{font-size:clamp(66px,5.6vw,96px)}
  .hw-low{display:inline;margin-top:auto}
  .hw-flags{margin-top:16px}
  .hw-joblogo{right:-24px;bottom:-34px;transform:none}
  .hw-half{width:56%}
  .hw-go{height:52px;margin-top:22px;padding:0 22px;font-size:16.5px;border-radius:15px}
  .hw-all{margin-top:30px}
}
@media (prefers-reduced-motion:reduce){.hw-img{transition:none}.hw-pic:hover .hw-img{transform:none}}
`;
