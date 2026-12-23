'use client';

// The top of the homepage, from Peter's Round 4 drawings (22 Dec 2026):
//   PromotedCard     a promoted conference in the hero: photo, big logo, dates, "Riga, LV", one button
//   ChairingSection  "Chairing today?": the chair with the gavel, the laptop and the phone together
//   MunillionBanner  today's game, in its own pixel hall
//   RunningSection   "Running a conference?": the real dashboard and the organiser
// On a phone MUNillion comes straight after the promoted conferences (VariantStagefront orders them).

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Press_Start_2P } from 'next/font/google';
import { ArrowRight } from 'lucide-react';
import IntentLink from '@/app/conferences/IntentLink';
import { CircleFlag } from '@/components/CircleFlag';
import CrispButton from '@/components/CrispButton';
import { LogoDisc } from '@/components/LogoDisc';
import VerifiedCheck from '@/components/VerifiedCheck';
import { formatConferenceDates } from '@/lib/conferenceDates';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { getCountryByName } from '@/lib/countries';
import { conferenceImageSrc } from '@/lib/listingImage';
import { isGavellingListing } from '@/lib/listings';
import { gradientFor } from '../ConferenceCard';
import type { LabConference } from './shared';
import { SANS } from './shared';

// Only the word MUNillion is set in it; fetched after the page, never ahead of the hero.
const pixel = Press_Start_2P({ subsets: ['latin'], weight: '400', display: 'swap', preload: false });

const INK = '#1C1410';
const SOFT = '#5C5248';
const PALE_GOLD = '#EED98A';

/** "14–18 Mar": the year is in the conference's name already. */
function shortDates(c: LabConference): string | null {
  if (c.dates_tbd || !c.start_date) return null;
  return formatConferenceDates(c.start_date, c.end_date, { style: 'dmy' }).replace(/ \d{4}/g, '');
}

/** City and country code: "Karachi, PK". */
export function cityAndCode(city: string | null | undefined, country: string | null | undefined): string {
  const code = country ? getCountryByName(country)?.code.toUpperCase() ?? country : '';
  return [city, code].filter(Boolean).join(', ');
}

export function PromotedCard({ conf, promoted, applied, member, onOpen, priority = false }: {
  conf: LabConference;
  /** A booked Spotlight wears the gold edge. */
  promoted: boolean;
  applied: boolean;
  member: boolean;
  /** Runs before the link opens (records the click). Return false to stay on the page. */
  onOpen?: () => boolean | void;
  priority?: boolean;
}) {
  const banner = conferenceImageSrc(conf, 'banner', conf.banner_url);
  const [g0, g1] = gradientFor(conf.acronym);
  const dates = shortDates(conf);
  const open = conf.window ? conf.window === 'open' : conf.delegate_price?.kind !== 'tbd' && !!conf.delegate_price;
  const word = member || applied || !open || isGavellingListing(conf) ? 'View' : 'Apply';
  return (
    <IntentLink
      href={`/conferences/${conf.slug}`}
      onClick={(e: React.MouseEvent) => { if (onOpen?.() === false) e.preventDefault(); }}
      aria-label={`${promoted ? 'Spotlight: ' : ''}${conferenceAcronymLabel(conf)}, ${cityAndCode(conf.city, conf.country)}${dates ? `, ${dates}` : ''}`}
      className="ht-prom group relative block overflow-hidden no-underline focus:outline-none focus-visible:ring-4 focus-visible:ring-[#EED98A]"
      style={{
        borderRadius: 24, color: '#FFFFFF', fontFamily: SANS, background: `linear-gradient(135deg, ${g0}, ${g1})`,
        boxShadow: `${promoted ? `0 0 0 2px ${PALE_GOLD}, ` : ''}0 18px 34px -16px rgba(0,0,0,0.6)`,
      }}
    >
      {banner && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={banner} alt="" decoding="async" fetchPriority={priority ? 'high' : undefined} className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none" />
      )}
      <span aria-hidden className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(10,20,14,0.12) 0%, rgba(10,20,14,0.10) 38%, rgba(10,20,14,0.88) 100%)' }} />
      <LogoDisc
        src={conferenceImageSrc(conf, 'logo', conf.logo_url)}
        alt=""
        size={80}
        fallbackText={conf.acronym.slice(0, 3).toUpperCase()}
        style={{ position: 'absolute', left: 16, top: 16, border: '3px solid #FFFFFF', boxSizing: 'border-box', boxShadow: '0 6px 16px rgba(0,0,0,0.35)' }}
      />
      {dates && (
        <span style={{ position: 'absolute', right: 14, top: 14, background: '#FFFFFF', color: INK, borderRadius: 16, padding: '7px 13px', fontSize: 14, fontWeight: 800, lineHeight: 1.25, whiteSpace: 'nowrap', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }}>{dates}</span>
      )}
      <span className="absolute flex items-end justify-between" style={{ left: 18, right: 14, bottom: 14, gap: 10 }}>
        <span style={{ minWidth: 0, textShadow: '0 1px 8px rgba(0,0,0,0.45)' }}>
          <span style={{ display: 'block', fontSize: 'clamp(18px, 1.65vw, 25px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1, overflowWrap: 'anywhere' }}>
            {conferenceAcronymLabel(conf)}
            {conf.is_verified && <VerifiedCheck verified size={19} noTooltip style={{ marginLeft: 7, verticalAlign: '-2px' }} />}
          </span>
          <span className="flex items-center" style={{ gap: 7, marginTop: 6, fontSize: 14, fontWeight: 600, lineHeight: 1.2 }}>
            <CircleFlag country={conf.country} size={16} decorative ring={false} loading="eager" />
            {cityAndCode(conf.city, conf.country)}
          </span>
        </span>
        <span
          className="ht-prom-go flex-shrink-0 inline-flex items-center justify-center"
          style={{ borderRadius: 12, fontSize: 15, fontWeight: 700, color: INK, background: word === 'Apply' ? PALE_GOLD : '#FFFFFF', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6), 0 1px 2px rgba(0,0,0,0.3)' }}
        >
          {word}
        </span>
      </span>
    </IntentLink>
  );
}

export function ChairingSection() {
  const router = useRouter();
  const [code, setCode] = useState('');
  // Straight to the join page with the code. /join itself recognises a chair
  // code (CODE-1234) and opens the chair tab.
  const join = () => {
    const c = code.trim().toUpperCase();
    if (c) router.push('/join?code=' + encodeURIComponent(c));
  };
  return (
    <section className="ht-chair" aria-labelledby="ht-chair-title">
      <div className="ht-chair-copy">
        <h2 id="ht-chair-title" className="ht-h2">Chairing today?</h2>
        <p className="ht-lead">Run the whole room from your laptop. Delegates follow on their phones</p>
        <div className="ht-chair-go">
          <CrispButton tone="forest" size={58} href="/create/sessions" style={{ width: '100%' }}>Start a committee</CrispButton>
          <form onSubmit={(e) => { e.preventDefault(); join(); }} className="ht-code">
            <input
              id="hs-sess-code" aria-label="Session code" value={code} onChange={(e) => setCode(e.target.value)}
              placeholder="Session code" maxLength={12} autoCapitalize="characters" autoComplete="off" spellCheck={false}
            />
            <button type="submit" disabled={!code.trim()} aria-label="Join"><ArrowRight size={20} strokeWidth={2.4} aria-hidden /></button>
          </form>
        </div>
      </div>
      <div className="ht-chair-stage">
        <Image src="/landing/chair-gavel.webp" alt="A chair raising the gavel" width={620} height={1062} sizes="(min-width: 1024px) 24vw, 35vw" className="ht-chair-man" />
        <Image src="/sessions/hero-laptop-2026-12.webp" alt="The chair's screen in Gavelling Sessions: the speakers list, the delegation on the floor and its speaking clock" width={1000} height={610} sizes="(min-width: 1024px) 46vw, 66vw" className="ht-chair-laptop" />
        <Image src="/sessions/hero-phone.webp" alt="A delegate's phone in Gavelling Sessions, with the speakers list and a Request to speak button" width={660} height={1141} sizes="(min-width: 1024px) 16vw, 24vw" className="ht-chair-phone" />
      </div>
    </section>
  );
}

const MOTES = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 137) % 100}%`, dur: `${7 + (i % 5) * 1.6}s`, delay: `${-((i * 1.7) % 9)}s`, gold: i % 3 !== 0,
}));

export function MunillionBanner() {
  return (
    <section className="ht-mun" aria-label="MUNillion, the daily MUN game">
      <Image src="/games/munillion-hall.webp" alt="" fill sizes="100vw" className="ht-mun-hall" />
      <span aria-hidden className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(8,14,26,0.88), rgba(8,14,26,0.42) 55%, rgba(8,14,26,0.35))' }} />
      {MOTES.map((m, i) => <span key={i} aria-hidden className="ht-mote" style={{ left: m.left, background: m.gold ? PALE_GOLD : '#F3EEDF', animationDuration: m.dur, animationDelay: m.delay }} />)}
      <div className="ht-mun-copy">
        <h2 className={`${pixel.className} ht-mun-word`} aria-label="MUNillion">
          {'MUNillion'.split('').map((l, i) => <span key={i} aria-hidden style={{ animationDelay: `${1.4 + i * 0.09}s` }}>{l}</span>)}
        </h2>
        <p>Today&rsquo;s 7 questions, thirty seconds each</p>
      </div>
      <CrispButton size={58} href="/munillion" className="relative flex-shrink-0"><span>Play<span className="ht-wide"> today&rsquo;s game</span></span></CrispButton>
    </section>
  );
}

export function RunningSection() {
  return (
    <section className="ht-run" aria-labelledby="ht-run-title">
      <div aria-hidden className="ht-run-card" />
      <div className="ht-run-copy">
        <h2 id="ht-run-title" className="ht-h2">Running a conference?</h2>
        <p className="ht-lead">Applications, allocations, payments and emails in one place. Organisers never pay</p>
        <CrispButton size={58} href="/conferences/new" style={{ marginTop: 26, padding: '0 28px' }}>List it free</CrispButton>
      </div>
      <div className="ht-run-stage">
        <Image src="/landing/organiser-dashboard.webp" alt="A conference's dashboard on Gavelling" width={1280} height={800} sizes="(min-width: 1024px) 46vw, 92vw" className="ht-run-dash" />
        <span className="ht-run-person"><Image src="/landing/organiser-laptop.webp" alt="A conference organiser with a laptop, pointing at you" width={620} height={980} sizes="(min-width: 1024px) 27vw, 40vw" /></span>
      </div>
    </section>
  );
}

/** One unit is a pixel of the 1440 drawing; it grows with the window up to 1920. */
export const HOME_TOP_CSS = `
.ht { --u: clamp(0.72px, calc(100vw / 1440), 1.34px); font-family: ${SANS}; color: ${INK}; }
.ht-h2 { margin: 0; font-weight: 800; font-size: clamp(38px, calc(56 * var(--u)), 72px); line-height: 1; letter-spacing: -0.042em; text-wrap: balance; }
.ht-lead { margin: 16px 0 0; font-size: clamp(17px, calc(19 * var(--u)), 23px); line-height: 1.45; color: ${SOFT}; text-wrap: pretty; }
.ht-prom { height: 186px; }
.ht-prom-go { height: 40px; padding: 0 14px; }

.ht-chair { position: relative; padding: 44px 0 0; overflow-x: clip; }
.ht-chair-copy { padding: 0 24px; max-width: 520px; margin: 0 auto; }
.ht-chair-go { display: flex; flex-direction: column; gap: 12px; margin-top: 26px; }
.ht-code { display: flex; align-items: center; height: 56px; border-radius: 16px; background: #fff; box-shadow: inset 0 0 0 1px rgba(28,20,16,0.18); }
.ht-code:focus-within { box-shadow: inset 0 0 0 2px #1B3828; }
.ht-code input { flex: 1; min-width: 0; height: 100%; border: 0; background: none; outline: none; padding: 0 0 0 18px; font: 700 17px/1 ${SANS}; letter-spacing: 0.08em; text-transform: uppercase; color: ${INK}; }
.ht-code input::placeholder { font-weight: 500; letter-spacing: 0; text-transform: none; color: ${SOFT}; opacity: 1; }
.ht-code button { width: 52px; height: 52px; display: inline-flex; align-items: center; justify-content: center; border: 0; background: none; color: ${INK}; cursor: pointer; border-radius: 14px; }
.ht-code button:disabled { cursor: default; }
.ht-code button:focus { outline: none; }
.ht-code button:focus-visible { outline: 2px solid #B6871F; outline-offset: -4px; }
.ht-chair-stage { position: relative; width: 100%; max-width: 760px; margin: 26px auto 0; aspect-ratio: 984 / 580; }
.ht-chair-stage img { position: absolute; height: auto; }
.ht-chair-man { left: 0; bottom: 0; width: 35.4%; }
.ht-chair-laptop { left: 25%; top: 8%; width: 67%; filter: drop-shadow(0 24px 26px rgba(40,30,12,0.25)); }
.ht-chair-phone { left: 78%; top: 17%; width: 21.5%; filter: drop-shadow(0 24px 22px rgba(40,30,12,0.35)); }

.ht-mun { position: relative; z-index: 2; margin: 0 8px; min-height: 128px; border-radius: 28px; overflow: hidden; color: #fff; background: #0B1220; display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 20px 16px 20px 20px; }
.ht-mun-hall { object-fit: cover; object-position: 50% 36%; animation: ht-drift 18s ease-in-out infinite alternate; }
.ht-mun-copy { position: relative; }
.ht-mun-copy p { margin: 14px 0 0; font-size: 16px; font-weight: 600; line-height: 1.35; text-wrap: balance; }
.ht-mun-word { margin: 0; display: flex; font-size: 19px; line-height: 1; color: ${PALE_GOLD}; text-shadow: 2px 2px 0 #3A2408; }
.ht-mun-word span { display: inline-block; animation: ht-hop 4.5s steps(6) infinite; }
.ht-mote { position: absolute; bottom: -6px; width: 4px; height: 4px; opacity: 0; animation: ht-mote 8s linear infinite; }
.ht-wide { display: none; }

.ht-run { position: relative; z-index: 2; margin: 0 8px; padding: 40px 0 0; border-radius: 28px; overflow: hidden; }
.ht-run-card { position: absolute; inset: 0; border-radius: 28px; background: #fff; box-shadow: 0 1px 2px rgba(60,44,20,0.10), 0 8px 22px -10px rgba(60,44,20,0.22); }
.ht-run-copy { position: relative; z-index: 2; padding: 0 20px; }
.ht-run-stage { position: relative; width: 100%; max-width: 760px; margin: 22px auto 0; aspect-ratio: 922 / 560; }
.ht-run-dash { position: absolute; left: 3%; top: 16%; width: 80%; height: auto; border-radius: 12px; box-shadow: 0 0 0 1px rgba(28,20,16,0.10), 0 28px 50px -22px rgba(28,20,16,0.5); }
.ht-run-person { position: absolute; right: 0; bottom: 0; width: 38%; height: 100%; overflow: hidden; }
.ht-run-person img { position: absolute; left: 0; top: 0; width: 100%; height: auto; }

@media (min-width: 1024px) {
  .ht-prom-go { height: 42px; padding: 0 17px; }
  .ht-prom { height: auto; flex: 1 1 0; min-height: 160px; }
  .ht-chair { display: grid; grid-template-columns: minmax(0, 1fr) calc(330 * var(--u)); gap: calc(34 * var(--u)); align-items: center; padding: calc(36 * var(--u)) calc(48 * var(--u)) 0 calc(44 * var(--u)); }
  .ht-chair-copy { grid-column: 2; grid-row: 1; padding: 0; margin: 0; }
  .ht-chair-go { width: min(100%, calc(270 * var(--u))); margin-top: 32px; }
  .ht-chair-stage { grid-column: 1; grid-row: 1; max-width: none; margin: 0; }
  .ht-mun { margin: 0 16px; min-height: calc(172 * var(--u)); border-radius: 32px; padding: 0 calc(48 * var(--u)); }
  .ht-mun-word { font-size: calc(40 * var(--u)); text-shadow: 4px 4px 0 #3A2408; }
  .ht-mun-copy p { font-size: clamp(17px, calc(20 * var(--u)), 25px); margin-top: 17px; }
  .ht-wide { display: inline; white-space: pre; }
  .ht-run { margin: 0 16px; padding: 0; overflow: visible; display: grid; grid-template-columns: calc(390 * var(--u)) minmax(0, 1fr); gap: calc(28 * var(--u)); padding-left: calc(52 * var(--u)); }
  .ht-run-card { top: calc(46 * var(--u)); border-radius: 32px; }
  .ht-run-copy { padding: calc(128 * var(--u)) 0 0; }
  .ht-run-stage { max-width: none; margin: 0; aspect-ratio: 938 / 576; }
  .ht-run-dash { left: 0; top: 23.5%; width: 69.5%; }
  .ht-run-person { width: 40%; border-radius: 0 0 32px 0; }
}
@keyframes ht-drift { from { transform: scale(1.06); } to { transform: scale(1.14) translate(-1.5%, 1.5%); } }
@keyframes ht-hop { 0%, 86%, 100% { transform: none; } 92% { transform: translateY(-9px); } }
@keyframes ht-mote { 0% { transform: translateY(0); opacity: 0; } 15% { opacity: 0.9; } 85% { opacity: 0.6; } 100% { transform: translateY(-260px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ht-mun-hall, .ht-mun-word span, .ht-mote { animation: none !important; } }
`;
