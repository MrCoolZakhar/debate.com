'use client';

// "Which countries do you go to?" as round flags (Peter, 29 Dec 2026, replacing the list with
// checkboxes). The person's own country stands first, then their continent and the countries with
// the most conferences: twenty in all. Any other is one search away and joins the front when picked.

import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { CircleFlag } from '@/components/CircleFlag';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { COUNTRY_CONTINENTS, UN_COUNTRIES, countryMatchRank, getCountryByName } from '@/lib/countries';
import { FOCUS, FOREST, INK, INK_SOFT, OUTFIT } from './authModalKit';

const SHOWN = 20;
/** The countries with the most conferences on Gavelling (counted 29 Dec 2026). Only the order of an offer. */
const BUSY = ['US', 'IN', 'TR', 'GB', 'PK', 'DE', 'CA', 'NL', 'FR', 'AE', 'ES', 'IT', 'PL', 'MX', 'EG', 'ID', 'SG', 'GR', 'CH', 'CN',
  'KR', 'SA', 'MY', 'MA', 'CZ', 'BR', 'JP', 'BD', 'NP', 'TH', 'AU', 'NG', 'KE', 'ZA', 'CO', 'PE', 'EC', 'PT', 'RO', 'BE', 'DK', 'IE', 'PH', 'JO', 'KZ', 'GH', 'AR', 'CL', 'NZ'];

/** Usual short forms, so every name keeps to one line under its flag. */
const SHORT: Record<string, string> = { GB: 'UK', US: 'USA', AE: 'UAE' };

const CSS = `
.gv-cc-search{display:block;width:100%;box-sizing:border-box;height:52px;padding:0 16px;border:1.5px solid #CFC4B0;border-radius:14px;background:#FFFFFF;font-family:${OUTFIT};font-size:16px;color:${INK};outline:none}
.gv-cc-search:focus{border-color:${INK};box-shadow:inset 0 0 0 1px ${INK}}
.gv-cc-search::placeholder{color:${INK_SOFT}}
.gv-cc{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px 4px;align-content:start;max-height:clamp(200px,calc(100dvh - 498px),384px);overflow-y:auto;margin:0 -8px;padding:6px 8px;scrollbar-width:thin;-webkit-mask-image:linear-gradient(#000 calc(100% - 24px),transparent);mask-image:linear-gradient(#000 calc(100% - 24px),transparent)}
.gv-cc-cell{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0;padding:4px 0;border:none;border-radius:14px;background:none;font-family:${OUTFIT};font-size:13px;line-height:1.2;font-weight:600;color:${INK};text-align:center;cursor:pointer;transition:transform 120ms ease}
.gv-cc-cell:active{transform:scale(0.96)}
.gv-cc-cell>span:last-child{max-width:100%;overflow-wrap:break-word;hyphens:auto;text-wrap:balance}
.gv-cc-disc{position:relative;display:block;width:56px;height:56px;border-radius:50%;transition:box-shadow 140ms ease}
.gv-cc-cell:hover .gv-cc-disc{box-shadow:0 0 0 2px #FFFFFF,0 0 0 4px #CFC4B0}
.gv-cc-cell[aria-checked="true"] .gv-cc-disc{box-shadow:0 0 0 3px #FFFFFF,0 0 0 6px ${FOREST}}
.gv-cc-tick{position:absolute;top:-5px;right:-6px;width:25px;height:25px;border-radius:50%;display:grid;place-items:center;background:${FOREST};color:#FFFFFF;border:2px solid #FFFFFF;box-sizing:border-box}
@media (max-width:743px){.gv-cc{grid-template-columns:repeat(4,minmax(0,1fr));gap:16px 4px;max-height:none;overflow:visible;-webkit-mask-image:none;mask-image:none}}
@media (prefers-reduced-motion:reduce){.gv-cc-cell,.gv-cc-disc{transition:none}}
`;

export default function CountryCircles({ chosen, onChange, label }: { chosen: string[]; onChange: (codes: string[]) => void; label: string }) {
  const [home, setHome] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  // Picked through the search and not among the twenty: they stay in sight, at the front.
  const [extra, setExtra] = useState<string[]>([]);

  useEffect(() => {
    let gone = false;
    void (async () => {
      const { data: { user } } = await supabaseAuthClient.auth.getUser();
      if (!user) return;
      const { data } = await supabaseAuthClient.from('profiles').select('nationality').eq('id', user.id).maybeSingle();
      const code = getCountryByName((data as { nationality: string | null } | null)?.nationality ?? '')?.code;
      if (!gone && code) setHome(code);
    })().catch(() => { /* the busiest countries are offered */ });
    return () => { gone = true; };
  }, []);

  const offer = useMemo(() => {
    const near = home ? BUSY.filter((c) => COUNTRY_CONTINENTS[c] === COUNTRY_CONTINENTS[home]).slice(0, 9) : [];
    return [...new Set([...(home ? [home] : []), ...near, ...BUSY])].slice(0, SHOWN);
  }, [home]);

  const term = query.trim();
  const codes = useMemo(() => {
    if (!term) return [...new Set([...extra, ...offer])];
    return UN_COUNTRIES
      .map((c) => ({ code: c.code, name: c.name, rank: countryMatchRank(c.name, term, 'en') }))
      .filter((c): c is { code: string; name: string; rank: number } => c.rank !== null)
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
      .slice(0, SHOWN).map((c) => c.code);
  }, [term, extra, offer]);

  function toggle(code: string) {
    if (chosen.includes(code)) { onChange(chosen.filter((c) => c !== code)); return; }
    onChange([...chosen, code]);
    if (term) { if (!offer.includes(code)) setExtra((p) => [code, ...p.filter((c) => c !== code)]); setQuery(''); }
  }

  return (
    <>
      <style>{CSS}</style>
      <input type="search" className="gv-cc-search" value={query} onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (term && codes[0]) toggle(codes[0]); } }}
        placeholder="Search any country" aria-label="Search any country" autoComplete="off" />
      <div className="gv-cc" role="group" aria-label={label}>
        {codes.map((code) => {
          const name = UN_COUNTRIES.find((c) => c.code === code)?.name ?? code;
          const on = chosen.includes(code);
          return (
            <button key={code} type="button" role="checkbox" aria-checked={on} aria-label={name} className={`gv-cc-cell ${FOCUS}`} onClick={() => toggle(code)}>
              <span className="gv-cc-disc"><CircleFlag code={code} size={56} decorative />{on && <span className="gv-cc-tick" aria-hidden><Check size={14} strokeWidth={3.2} /></span>}</span>
              <span>{SHORT[code] ?? name}</span>
            </button>
          );
        })}
      </div>
      {codes.length === 0 && <p className="gv-hint">No country matches that.</p>}
    </>
  );
}
