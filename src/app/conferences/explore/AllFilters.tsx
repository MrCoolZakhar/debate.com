'use client';

// ── All Filters on Explore (Peter's Round 4, 22 Dec 2026) ───────────────────
// Every filter in one panel, most used first: where, applications, price in
// the visitor's own currency, experience, a crisis, the checkmark, level,
// format, size and the committee. It opens from the Filters button inside the
// search pill (full screen on phones, where it also holds When and Sort). Every
// press filters the page behind it at once; the button at the foot says how
// many are left.

import { useMemo, useState } from 'react';
import { BadgeCheck, Heart, Search, Siren, X } from 'lucide-react';
import GrowDialog from '@/components/GrowDialog';
import GSelect, { type GSelectOption } from '@/components/GSelect';
import CrispButton from '@/components/CrispButton';
import { CircleFlag } from '@/components/CircleFlag';
import { useScrollLock } from '@/hooks/useScrollLock';
import { CURRENCIES, currencySymbol } from '@/lib/currencies';
import { useFxRates } from '@/lib/fxRates';
import {
  ROLE_OPTIONS, SIZE_OPTIONS, priceSteps,
  type ExploreSort, type PriceFilter, type RoleKey, type SizeKey,
} from './exploreFilters';
import MonthRange from './MonthRange';
import { EXPERIENCE_OPTIONS, type CommitteeIndex, type ExperienceKey } from './exploreCommittees';
import type { DateTab } from './ExploreChrome';

const FONT = 'var(--font-brand), sans-serif';

export interface FilterValues {
  /** Chosen regions; a conference in any of them, or in a chosen country, matches. */
  continents: string[];
  /** Chosen countries (ISO identities). */
  countries: string[];
  city: string;
  roles: ReadonlySet<RoleKey>;
  price: PriceFilter;
  max: number | null;
  currency: string;
  experience: ExperienceKey[];
  crisis: boolean;
  checkmark: boolean;
  sponsored: boolean;
  level: '' | 'school' | 'university';
  format: '' | 'in-person' | 'online';
  size: SizeKey[];
  committees: string[];
}

export interface PlaceCount { id: string; name: string; code?: string; count: number }

const CSS = `
.gf-panel { flex-shrink: 0; width: min(780px, calc(100vw - 32px)); height: min(860px, calc(100dvh - 48px)); display: flex; flex-direction: column; background: #FAF8F3; border-radius: 28px; overflow: hidden; box-shadow: 0 30px 80px -20px rgba(28,20,16,0.5); color: #1C1410; font-family: ${FONT}; }
.gf-top { display: flex; align-items: center; justify-content: space-between; padding: 24px 32px 12px; }
.gf-top h2 { margin: 0; font-size: 32px; font-weight: 800; letter-spacing: -0.025em; }
.gf-x { width: 44px; height: 44px; border: 0; border-radius: 9999px; background: #FFFFFF; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 1px 2px rgba(60,44,20,0.14), 0 4px 12px -4px rgba(60,44,20,0.22); }
.gf-scroll { flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; padding: 4px 32px 32px; }
.gf-sec { margin-top: 26px; } .gf-sec:first-child { margin-top: 0; }
.gf-h { margin: 0 0 11px; font-size: 19px; font-weight: 800; letter-spacing: -0.01em; }
.gf-hrow { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 11px; } .gf-hrow .gf-h { margin: 0; }
.gf-chips { display: flex; flex-wrap: wrap; gap: 9px; }
.gf-chip { height: 44px; padding: 0 17px; border: 0; border-radius: 13px; background: #FFFFFF; color: #1C1410; font: 700 15.5px/1 ${FONT}; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; box-shadow: inset 0 0 0 1px rgba(28,20,16,0.14); transition: background-color 140ms ease, transform 140ms ease; }
.gf-chip:hover { background: #F4EFE4; } .gf-chip:active { transform: scale(0.96); }
.gf-chip em { font-style: normal; font-weight: 600; font-size: 14px; color: #5C5248; font-variant-numeric: tabular-nums; }
.gf-chip[aria-pressed="true"], .gf-max.is-on { background: #1B3828; color: #FFFFFF; box-shadow: none; } .gf-chip[aria-pressed="true"] em { color: rgba(255,255,255,0.78); }
.gf-chip:focus-visible, .gf-x:focus-visible, .gf-link:focus-visible, .gf-sw:focus-visible, .gf-com:focus-visible { outline: 3px solid #B6871F; outline-offset: 2px; }
.gf-max { height: 44px; padding: 0 7px 0 16px; border-radius: 13px; background: #FFFFFF; display: inline-flex; align-items: center; gap: 8px; font: 700 15.5px/1 ${FONT}; box-shadow: inset 0 0 0 1px rgba(28,20,16,0.14); }
.gf-max input { width: 76px; height: 32px; border: 0; border-radius: 8px; padding: 0 9px; background: #F1ECE0; color: #1C1410; font: 700 16px/1 ${FONT}; } .gf-max.is-on input { background: #FFFFFF; }
.gf-max input:focus { outline: 2px solid #B6871F; }
.gf-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.gf-lab { display: block; margin: 14px 0 6px; font-size: 14px; font-weight: 700; color: #5C5248; }
.gf-sel { min-height: 50px !important; border-radius: 13px !important; border: 1px solid rgba(28,20,16,0.14) !important; font-size: 16px !important; font-weight: 700 !important; }
.gf-sw { display: flex; align-items: center; gap: 13px; width: 100%; text-align: left; border: 0; background: #FFFFFF; border-radius: 18px; padding: 13px 16px; cursor: pointer; color: inherit; font-family: ${FONT}; box-shadow: 0 1px 2px rgba(60,44,20,0.10), 0 8px 20px -12px rgba(60,44,20,0.24); }
.gf-sw b { display: block; font-size: 16px; font-weight: 700; } .gf-sw span span { display: block; font-size: 14px; color: #5C5248; margin-top: 2px; font-variant-numeric: tabular-nums; }
.gf-tog { flex-shrink: 0; width: 48px; height: 28px; border-radius: 99px; background: #D5CBB6; padding: 3px; transition: background-color 160ms ease; } .gf-tog i { display: block; width: 22px; height: 22px; border-radius: 99px; background: #FFFFFF; box-shadow: 0 1px 3px rgba(0,0,0,0.25); transition: transform 180ms cubic-bezier(0.22,1,0.36,1); }
[aria-checked="true"] > .gf-tog { background: #1B3828; } [aria-checked="true"] > .gf-tog i { transform: translateX(20px); }
.gf-coms { display: grid; grid-template-columns: repeat(6, minmax(0,1fr)); gap: 10px 8px; }
.gf-com { border: 0; background: none; border-radius: 16px; padding: 9px 4px; cursor: pointer; color: inherit; font-family: ${FONT}; display: flex; flex-direction: column; align-items: center; gap: 7px; transition: background-color 140ms ease; }
.gf-com:hover { background: #F1ECE0; } .gf-com[aria-pressed="true"] { background: #FFFFFF; box-shadow: 0 0 0 2.5px #1B3828; }
.gf-com img { width: 50px; height: 42px; object-fit: contain; } .gf-com b { font-size: 14.5px; font-weight: 700; line-height: 1.15; text-align: center; overflow-wrap: anywhere; } .gf-com span { font-size: 13.5px; color: #5C5248; font-variant-numeric: tabular-nums; margin-top: -4px; }
.gf-link { border: 0; background: none; padding: 4px 0; color: #1C1410; font: 700 15.5px/1.2 ${FONT}; cursor: pointer; text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; border-radius: 4px; }
.gf-find { display: flex; align-items: center; gap: 9px; height: 46px; padding: 0 14px; margin-bottom: 12px; border-radius: 13px; background: #FFFFFF; box-shadow: inset 0 0 0 1px rgba(28,20,16,0.14); } .gf-find input { flex: 1; min-width: 0; border: 0; background: none; outline: none; font: 500 16px/1 ${FONT}; color: #1C1410; }
.gf-foot { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 32px; background: #FFFFFF; box-shadow: 0 -12px 28px -14px rgba(60,44,20,0.28); }
.gf-note { margin: 10px 0 0; font-size: 14px; color: #8B2020; }
@media (max-width: 639px) {
  .gf-panel { width: 100vw; height: 100dvh; border-radius: 0; }
  .gf-top { padding: 16px 18px 8px; } .gf-top h2 { font-size: 27px; } .gf-scroll { padding: 4px 18px 24px; } .gf-foot { padding: 12px 18px calc(12px + env(safe-area-inset-bottom)); }
  .gf-two { grid-template-columns: 1fr; gap: 10px; } .gf-coms { grid-template-columns: repeat(4, minmax(0,1fr)); } .gf-lab { margin-top: 10px; }
}
@media (min-width: 640px) { .gf-phone { display: none; } }
@media (prefers-reduced-motion: reduce) { .gf-tog i, .gf-chip { transition: none; } }
`;

function Chip({ on, onClick, children, count }: { on: boolean; onClick: () => void; children: React.ReactNode; count?: number }) {
  return (
    <button type="button" className="gf-chip" aria-pressed={on} onClick={onClick}>
      {children}{count !== undefined && <em>{count.toLocaleString('en-GB')}</em>}
    </button>
  );
}

function Switch({ on, onClick, icon, title, count }: { on: boolean; onClick: () => void; icon: React.ReactNode; title: string; count: number | null }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="gf-sw" onClick={onClick}>
      {icon}
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>{title}</b>
        {count !== null && <span>{count.toLocaleString('en-GB')} {count === 1 ? 'conference' : 'conferences'}</span>}
      </span>
      <span className="gf-tog" aria-hidden><i /></span>
    </button>
  );
}

const flip = <T,>(xs: T[], x: T): T[] => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

export default function AllFilters({
  values: v, set, onClear, onClose, resultCount, continentLabels, countries, cities, counts, committees, committeesFailed, facetsFailed, dateTabs, from, to, onRange, sort, onSort, countryLimit,
}: {
  values: FilterValues;
  set: (patch: Partial<FilterValues>) => void;
  onClear: () => void;
  onClose: () => void;
  resultCount: number;
  continentLabels: Record<string, string>;
  /** Countries with an upcoming conference, most first. */
  countries: PlaceCount[];
  /** Cities of the chosen country (or continent), most first. */
  cities: { name: string; count: number }[];
  counts: { size: Record<SizeKey, number>; checkmark: number; sponsored: number };
  committees: CommitteeIndex | null;
  committeesFailed: boolean;
  facetsFailed: boolean;
  dateTabs: DateTab[];
  /** The months chosen in When, as a first and last day. */
  from: string;
  to: string;
  onRange: (from: string, to: string) => void;
  /** The most countries that can be chosen at once. */
  countryLimit: number;
  sort: ExploreSort;
  onSort: (s: ExploreSort) => void;
}) {
  useScrollLock(true);
  useFxRates();
  const [allCommittees, setAllCommittees] = useState(false);
  const [find, setFind] = useState('');

  const com = useMemo(() => {
    const exp = [0, 0, 0, 0];
    let crisis = 0;
    for (const [bits, c] of Object.values(committees?.conferences ?? {})) {
      for (let i = 0; i < 4; i++) if (bits & (1 << i)) exp[i] += 1;
      crisis += c;
    }
    return { exp, crisis };
  }, [committees]);

  const steps = priceSteps(v.currency);
  const sym = currencySymbol(v.currency);
  const money = (n: number) => `${sym}${sym.length > 1 && /[A-Z]$/.test(sym) ? ' ' : ''}${n.toLocaleString('en-GB')}`;
  const currencyOptions = useMemo<GSelectOption[]>(() => CURRENCIES.map((c) => ({ value: c.code, label: c.symbol === c.code ? c.code : `${c.code} ${c.symbol}`, hint: c.name })), []);

  const countryOptions = useMemo<GSelectOption[]>(() => [
    ...countries.filter((c) => !v.countries.includes(c.id)).map((c) => ({
      value: c.id, label: c.name, hint: `${c.count} ${c.count === 1 ? 'conference' : 'conferences'}`,
      icon: c.code ? <CircleFlag code={c.code} size={24} decorative /> : undefined,
    })),
  ], [countries, v.countries]);
  const chosenCountries: PlaceCount[] = v.countries.map((id) => countries.find((c) => c.id === id) ?? { id, name: id, count: 0 });
  const cityOptions = useMemo<GSelectOption[]>(() => [
    { value: '', label: 'Any city' },
    ...cities.map((c) => ({ value: c.name, label: c.name, hint: `${c.count} ${c.count === 1 ? 'conference' : 'conferences'}` })),
  ], [cities]);

  const list = committees?.committees ?? [];
  const q = find.trim().toLowerCase();
  const shown = allCommittees ? list.filter((c) => !q || c.label.toLowerCase().includes(q)) : (() => {
    // The six most common ones, and any chosen one that is not among them.
    const top = list.slice(0, 6);
    return [...top, ...list.filter((c) => v.committees.includes(c.key) && !top.includes(c))];
  })();

  return (
    <GrowDialog originSelector="[data-explore-filters]" onClose={onClose} panelClassName="gf-panel" backdropStyle={{ background: 'rgba(28,20,16,0.55)' }} ariaLabel="All filters">
      {(close) => (
        <>
          <style>{CSS}</style>
          <div className="gf-top">
            <h2>All Filters</h2>
            <button type="button" className="gf-x" onClick={close} aria-label="Close"><X size={20} strokeWidth={2.5} aria-hidden /></button>
          </div>
          <div className="gf-scroll">
            <section className="gf-sec">
              <h3 className="gf-h">Where</h3>
              <div className="gf-chips">
                {['europe', 'asia', 'north-america', 'africa', 'south-america', 'oceania'].map((k) => (
                  <Chip key={k} on={v.continents.includes(k)} onClick={() => set({ continents: flip(v.continents, k), city: '' })}>{continentLabels[k]}</Chip>
                ))}
              </div>
              <div className="gf-two">
                <div>
                  <label className="gf-lab" htmlFor="gf-country">Country</label>
                  <GSelect id="gf-country" className="gf-sel" value="" disabled={v.countries.length >= countryLimit} placeholder={v.countries.length >= countryLimit ? `Up to ${countryLimit} countries` : v.countries.length > 0 ? 'Add another country' : 'Any country'} options={countryOptions} onChange={(id) => { if (id) set({ countries: [...v.countries, id], city: '' }); }} searchPlaceholder="Search countries" />
                </div>
                <div>
                  <label className="gf-lab" htmlFor="gf-city">City</label>
                  <GSelect id="gf-city" className="gf-sel" value={v.city} options={cityOptions} onChange={(c) => set({ city: c })} searchPlaceholder="Search cities" />
                </div>
              </div>
              {chosenCountries.length > 0 && (
                <div className="gf-chips" style={{ marginTop: 12 }}>
                  {chosenCountries.map((c) => (
                    <button key={c.id} type="button" className="gf-chip" aria-pressed="true" aria-label={`Remove ${c.name}`} onClick={() => set({ countries: v.countries.filter((x) => x !== c.id), city: '' })}>
                      {c.code && <CircleFlag code={c.code} size={20} decorative />}{c.name}<X size={15} strokeWidth={2.6} aria-hidden />
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="gf-sec gf-phone">
              <h3 className="gf-h">When</h3>
              <div className="gf-chips">
                {dateTabs.map((t) => <Chip key={t.key} on={t.active} onClick={t.onClick}>{t.label}</Chip>)}
              </div>
              <span className="gf-lab">From month to month</span>
              <MonthRange from={from} to={to} onChange={onRange} />
            </section>

            <section className="gf-sec">
              <h3 className="gf-h">Applications open for</h3>
              <div className="gf-chips">
                {[...ROLE_OPTIONS].sort((a, b) => Number(b.key === 'delegate') - Number(a.key === 'delegate')).map((r) => (
                  <Chip key={r.key} on={v.roles.has(r.key)} onClick={() => set({ roles: new Set(flip([...v.roles], r.key)) })}>{r.label}</Chip>
                ))}
              </div>
              {facetsFailed && <p className="gf-note">Filters by open applications and price are unavailable right now</p>}
            </section>

            <section className="gf-sec">
              <div className="gf-hrow">
                <h3 className="gf-h">Price</h3>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 14.5, fontWeight: 600, color: '#5C5248' }}>
                  Currency
                  <GSelect aria-label="Currency" value={v.currency} options={currencyOptions} onChange={(c) => set({ currency: c, max: null, price: v.price === 'max' ? '' : v.price })} style={{ width: 118, minHeight: 42, borderRadius: 12, fontWeight: 700, fontSize: 15, borderWidth: 1, borderColor: 'rgba(28,20,16,0.14)' }} align="end" panelMinWidth={260} searchPlaceholder="Search currencies" />
                </span>
              </div>
              <div className="gf-chips">
                <Chip on={v.price === ''} onClick={() => set({ price: '', max: null })}>Any price</Chip>
                <Chip on={v.price === 'free'} onClick={() => set({ price: v.price === 'free' ? '' : 'free' })}>Free</Chip>
                <Chip on={v.price === 'under50'} onClick={() => set({ price: v.price === 'under50' ? '' : 'under50' })}>Under {money(steps.under50)}</Chip>
                <Chip on={v.price === 'under100'} onClick={() => set({ price: v.price === 'under100' ? '' : 'under100' })}>Under {money(steps.under100)}</Chip>
                <label className={`gf-max${v.price === 'max' ? ' is-on' : ''}`}>
                  Max {sym}
                  <input
                    inputMode="numeric" value={v.max ?? ''} placeholder={String(Math.round(steps.under100 * 0.75))} aria-label={`Highest price in ${v.currency}`}
                    onChange={(e) => { const n = Number(e.target.value.replace(/[^\d]/g, '').slice(0, 9)); set(n > 0 ? { max: n, price: 'max' } : { max: null, price: '' }); }}
                  />
                </label>
              </div>
            </section>

            <section className="gf-sec">
              <h3 className="gf-h">Your experience</h3>
              <div className="gf-chips">
                {EXPERIENCE_OPTIONS.map((e, i) => (
                  <Chip key={e.key} on={v.experience.includes(e.key)} count={committees ? com.exp[i] : undefined} onClick={() => set({ experience: flip(v.experience, e.key) })}>{e.label}</Chip>
                ))}
              </div>
              {committeesFailed && <p className="gf-note">Filters by experience and committee are unavailable right now</p>}
            </section>

            <section className="gf-sec gf-two">
              <Switch on={v.crisis} onClick={() => set({ crisis: !v.crisis })} title="Has a crisis" count={committees ? com.crisis : null} icon={<Siren size={30} strokeWidth={2} style={{ color: '#B3262B', flexShrink: 0 }} aria-hidden />} />
              <Switch on={v.checkmark} onClick={() => set({ checkmark: !v.checkmark })} title="Gavelling verified" count={counts.checkmark} icon={<BadgeCheck size={34} strokeWidth={2.2} fill="#2F8DEB" style={{ color: '#FFFFFF', flexShrink: 0 }} aria-hidden />} />
              {(counts.sponsored > 0 || v.sponsored) && (
                <Switch on={v.sponsored} onClick={() => set({ sponsored: !v.sponsored })} title="Pays your credit" count={counts.sponsored} icon={<Heart size={28} strokeWidth={2} fill="rgba(179,38,43,0.18)" style={{ color: '#B3262B', flexShrink: 0 }} aria-hidden />} />
              )}
            </section>

            <div className="gf-two" style={{ marginTop: 26 }}>
              <section>
                <h3 className="gf-h">Level</h3>
                <div className="gf-chips">
                  <Chip on={v.level === 'school'} onClick={() => set({ level: v.level === 'school' ? '' : 'school' })}>High school</Chip>
                  <Chip on={v.level === 'university'} onClick={() => set({ level: v.level === 'university' ? '' : 'university' })}>University</Chip>
                </div>
              </section>
              <section>
                <h3 className="gf-h">Format</h3>
                <div className="gf-chips">
                  <Chip on={v.format === 'in-person'} onClick={() => set({ format: v.format === 'in-person' ? '' : 'in-person' })}>In person</Chip>
                  <Chip on={v.format === 'online'} onClick={() => set({ format: v.format === 'online' ? '' : 'online' })}>Online</Chip>
                </div>
              </section>
            </div>

            <section className="gf-sec">
              <h3 className="gf-h">Size</h3>
              <div className="gf-chips">
                {SIZE_OPTIONS.map((s) => <Chip key={s.key} on={v.size.includes(s.key)} count={counts.size[s.key]} onClick={() => set({ size: flip(v.size, s.key) })}>{s.label}</Chip>)}
              </div>
            </section>

            {list.length > 0 && (
              <section className="gf-sec">
                <div className="gf-hrow">
                  <h3 className="gf-h">Committee</h3>
                  <button type="button" className="gf-link" onClick={() => { setAllCommittees((x) => !x); setFind(''); }}>{allCommittees ? 'Show fewer' : 'All committees'}</button>
                </div>
                {allCommittees && (
                  <label className="gf-find">
                    <Search size={18} strokeWidth={2.4} aria-hidden />
                    <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search committees" aria-label="Search committees" autoComplete="off" />
                  </label>
                )}
                <div className="gf-coms">
                  {shown.map((c) => (
                    <button key={c.key} type="button" className="gf-com" aria-pressed={v.committees.includes(c.key)} onClick={() => set({ committees: flip(v.committees, c.key).slice(-12) })}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.logo ?? '/committee-emblems/gavel.svg'} alt="" loading="lazy" />
                      <b>{c.label}</b>
                      <span>{c.count}</span>
                    </button>
                  ))}
                </div>
                {allCommittees && shown.length === 0 && <p style={{ margin: 0, fontSize: 15, color: '#5C5248' }}>No committee by that name</p>}
              </section>
            )}

            <section className="gf-sec gf-phone">
              <h3 className="gf-h">Sort by</h3>
              <div className="gf-chips">
                {([['best', 'Recommended'], ['asc', 'Soonest'], ['desc', 'Latest']] as [ExploreSort, string][]).map(([k, l]) => <Chip key={k} on={sort === k} onClick={() => onSort(k)}>{l}</Chip>)}
              </div>
            </section>
          </div>
          <div className="gf-foot">
            <CrispButton tone="line" size={54} onClick={onClear}>Clear all</CrispButton>
            <CrispButton size={54} onClick={close}>
              {resultCount === 0 ? 'No conferences match' : `Show ${resultCount.toLocaleString('en-GB')} ${resultCount === 1 ? 'conference' : 'conferences'}`}
            </CrispButton>
          </div>
        </>
      )}
    </GrowDialog>
  );
}
