'use client';

// The top of a country hub (/conferences/in/<country>): the big round flag with
// conference logos on two orbits, the title, the city chips and the upcoming
// conferences as cards under their month (owner, 22 Dec 2026). Server-rendered,
// so every conference link is in the raw HTML; the client only filters by city.
// Gavelling's own colours: this is a Gavelling page, not a conference's.

import { useState } from 'react';
import IntentLink from '@/app/conferences/IntentLink';
import { CircleFlag } from '@/components/CircleFlag';
import { LogoDisc } from '@/components/LogoDisc';
import { GoldWord } from '@/components/BrandHeading';
import { NotOnGavellingMark } from '@/components/conferences/NotOnGavellingMark';

export interface BoardConference {
  id: string;
  slug: string;
  short: string;
  /** Empty when it only repeats the short name. */
  full: string;
  city: string;
  dates: string;
  /** "December 2026", or "Dates to Be Decided". */
  month: string;
  logo: string | null;
  listing: boolean;
  /** Organiser conferences only: the delegate price and the application window. */
  price: string | null;
  window: string | null;
}

const INK = '#1C1410';
const INK_SOFT = '#5C5140';
const MAX_CHIPS = 8;

// Where each logo sits, from the flag's centre: [x, y, diameter]. Mirrored pairs, bigger near the flag.
const ORBIT: [number, number, number][] = [
  [-300, 0, 84], [300, 0, 84], [-236, -74, 62], [236, -74, 62], [-236, 74, 62], [236, 74, 62],
  [-525, 0, 72], [525, 0, 72], [-476, -67, 56], [476, -67, 56], [-476, 67, 56], [476, 67, 56],
  [-645, -40, 46], [645, -40, 46], [-645, 40, 46], [645, 40, 46],
];

const CSS = `
.cb-stage{position:relative;height:340px;margin:0 calc(50% - 50vw);overflow:hidden}
.cb-paths{position:absolute;left:50%;top:0;margin-left:-720px;fill:none;stroke:#1B3828;stroke-opacity:.09;stroke-width:1.2}
.cb-flag{position:absolute;z-index:1;left:50%;top:20px;width:300px;height:300px;margin-left:-150px;border-radius:50%;padding:14px;background:#fff;box-shadow:0 30px 60px -20px rgba(27,56,40,.35),0 2px 6px rgba(27,56,40,.08)}
.cb-orb{position:absolute;left:calc(50% + var(--x) - var(--s) / 2);top:calc(170px + var(--y) - var(--s) / 2)}
.cb-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:48px 12px;margin-top:46px;list-style:none;padding:0}
@media (min-width:720px){.cb-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:54px 18px;margin-top:52px}}
@media (min-width:1024px){.cb-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media (min-width:1280px){.cb-grid{grid-template-columns:repeat(5,minmax(0,1fr))}}
@media (min-width:1800px){.cb-grid{grid-template-columns:repeat(6,minmax(0,1fr))}}
@media (max-width:1379px){.cb-orb:nth-of-type(n+13){display:none}}
@media (max-width:1139px){.cb-orb:nth-of-type(n+7),.cb-paths{display:none}}
@media (max-width:719px){
.cb-stage{height:262px}
.cb-flag{width:220px;height:220px;margin-left:-110px;top:15px;padding:10px}
.cb-orb{left:calc(50% - var(--s) / 2);top:calc(125px - var(--s) / 2);transform:translate(var(--px),var(--py)) scale(calc(46 / var(--n)))}
.cb-chips{flex-wrap:nowrap!important;justify-content:flex-start!important;overflow-x:auto;margin-left:-16px;margin-right:-16px;padding:2px 16px 10px}
}
`;

// The six logos a phone has room for, round the flag.
const PHONE: [number, number][] = [[150, 0], [-150, 0], [-128, -82], [128, -82], [-128, 82], [128, 82]];

export default function CountryBoard({ name, code, sub, orbit, conferences, lead = null }: {
  name: string;
  code: string;
  sub: string;
  orbit: { id: string; short: string; logo: string }[];
  conferences: BoardConference[];
  /** Drawn between the city buttons and the first month: the booked Spotlights. */
  lead?: React.ReactNode;
}) {
  const [city, setCity] = useState<string | null>(null);

  const counts = new Map<string, number>();
  for (const c of conferences) if (c.city) counts.set(c.city, (counts.get(c.city) ?? 0) + 1);
  const chips = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MAX_CHIPS);

  const months = new Map<string, BoardConference[]>();
  for (const c of conferences) {
    if (city && c.city !== city) continue;
    months.set(c.month, [...(months.get(c.month) ?? []), c]);
  }

  return (
    <>
      <style>{CSS}</style>
      <div className="cb-stage" aria-hidden="true">
        {orbit.length >= 6 && (
          <svg className="cb-paths" width="1440" height="340" viewBox="0 0 1440 340">
            <ellipse cx="720" cy="170" rx="300" ry="120" />
            <ellipse cx="720" cy="170" rx="525" ry="158" />
            <ellipse cx="720" cy="170" rx="665" ry="166" />
          </svg>
        )}
        {orbit.slice(0, ORBIT.length).map((o, i) => {
          const [x, y, s] = ORBIT[i];
          const phone = PHONE[i];
          return (
            <span
              key={o.id}
              className={`cb-orb ${phone ? '' : 'hidden md:block'}`}
              style={{ '--x': `${x}px`, '--y': `${y}px`, '--s': `${s}px`, '--n': s, '--px': `${phone?.[0] ?? 0}px`, '--py': `${phone?.[1] ?? 0}px` } as React.CSSProperties}
            >
              <LogoDisc src={o.logo} alt="" size={s} fallbackText={o.short.slice(0, 2)} style={{ border: '3px solid #fff' }} />
            </span>
          );
        })}
        <div className="cb-flag">
          <CircleFlag code={code} size={300} decorative loading="eager" style={{ width: '100%', height: '100%', minWidth: 0 }} />
        </div>
      </div>

      <header style={{ textAlign: 'center' }}>
        <h1 style={{ fontWeight: 900, fontSize: 'clamp(32px, 3.9vw, 56px)', letterSpacing: '-0.035em', lineHeight: 1.06, color: INK, margin: '14px 0 0', textWrap: 'balance' }}>
          Model United Nations Conferences in <GoldWord>{name}</GoldWord>
        </h1>
        <p style={{ marginTop: 12, fontSize: 'clamp(15px, 1.2vw, 17px)', color: INK_SOFT, fontWeight: 500, textWrap: 'balance' }}>{sub}</p>
        {chips.length > 1 && (
          <div className="cb-chips flex flex-wrap justify-center gap-2.5" style={{ marginTop: 24 }}>
            {[[null, conferences.length] as const, ...chips].map(([label, n]) => {
              const on = city === label;
              return (
                <button
                  key={label ?? 'all'}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCity(label)}
                  className="shrink-0 whitespace-nowrap rounded-xl px-4 py-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
                  style={{
                    fontSize: 14, fontWeight: 600, cursor: 'pointer', border: 0,
                    background: on ? 'linear-gradient(180deg, #2A5240, #1B3828)' : '#fff',
                    color: on ? '#fff' : INK,
                    boxShadow: '0 1px 2px rgba(27,56,40,0.08), 0 6px 16px -8px rgba(27,56,40,0.2)',
                  }}
                >
                  {label ?? `All ${name}`}
                  <span style={{ marginLeft: 7, color: on ? '#EED98A' : '#8A7D68', fontVariantNumeric: 'tabular-nums' }}>{n}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {lead}

      {[...months.entries()].map(([month, list]) => (
        <section key={month} style={{ marginTop: 44 }}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 style={{ fontSize: 'clamp(23px, 2vw, 28px)', fontWeight: 800, letterSpacing: '-0.02em', color: INK, margin: 0 }}>{month}</h2>
            <span style={{ fontSize: 15, fontWeight: 600, color: '#8A7D68', fontVariantNumeric: 'tabular-nums' }}>{list.length}</span>
          </div>
          <ul className="cb-grid">
            {list.map((c) => (
              <li key={c.id} className="flex">
                <IntentLink
                  href={`/conferences/${c.slug}`}
                  className="relative flex w-full flex-col items-center rounded-[22px] px-3 pb-4 text-center transition-transform duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
                  style={{ paddingTop: 52, background: '#fff', textDecoration: 'none', boxShadow: '0 1px 2px rgba(27,56,40,0.06), 0 18px 34px -18px rgba(27,56,40,0.22)' }}
                >
                  <span className="absolute left-1/2 -translate-x-1/2" style={{ top: -40 }}>
                    <LogoDisc src={c.logo} alt="" size={80} fallbackText={c.short.slice(0, 2)} style={{ border: '3px solid #fff' }} />
                  </span>
                  <span className="[overflow-wrap:anywhere]" style={{ fontSize: 'clamp(16px, 1.35vw, 19px)', fontWeight: 800, letterSpacing: '-0.015em', lineHeight: 1.2, color: INK }}>{c.short}</span>
                  {c.full && <span className="[overflow-wrap:anywhere]" style={{ marginTop: 5, fontSize: 12.5, lineHeight: 1.4, color: '#6E6352' }}>{c.full}</span>}
                  <span className="mt-auto flex flex-col items-center gap-0.5" style={{ paddingTop: 16 }}>
                    <span style={{ fontSize: 14.5, fontWeight: 700, color: '#1B3828', fontVariantNumeric: 'tabular-nums' }}>{c.dates}</span>
                    <span style={{ fontSize: 13, fontWeight: 500, color: '#8A7D68' }}>{c.city}</span>
                    {c.listing
                      ? <NotOnGavellingMark size="xs" style={{ marginTop: 8 }} />
                      : (c.price || c.window) && <span style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: '#1B3828' }}>{[c.price, c.window].filter(Boolean).join(' · ')}</span>}
                  </span>
                </IntentLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
