'use client';

// The conference picker of the sign-up pop-up (owner: Peter, 19 Dec 2026):
// circles with each conference's logo, its name, dates, city and flag. A person
// picks ones they have been to or would like to go to. What is offered, and in
// which order (Harvard WorldMUN first, then spotlights, then conferences in the
// countries they chose), is the database's call: src/lib/conferencePicks.ts.
// This component only draws and reports presses; the parent owns the chosen
// list and the save.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { LogoDisc } from '@/components/LogoDisc';
import { CircleFlag } from '@/components/CircleFlag';
import { NotOnGavellingMark } from '@/components/conferences/NotOnGavellingMark';
import { conferenceImageSrc } from '@/lib/listingImage';
import { DATES_TO_BE_DECIDED, formatConferenceDates, hasNoDates } from '@/lib/conferenceDates';
import { fetchPickSuggestions, pickPlace, type PickConference } from '@/lib/conferencePicks';
import { FloatInput, FOCUS, FOREST, INK, INK_SOFT, HAIR, OUTFIT, TextButton } from './authModalKit';

const DISC = 72;

const CSS = `
.gv-cp-scroll{max-height:min(50svh,430px);overflow-y:auto;margin:0 -6px;padding:8px 6px 4px;overscroll-behavior:contain}
.gv-cp-h{margin:14px 0 10px;font-family:${OUTFIT};font-size:13px;font-weight:700;color:${INK}}
.gv-cp-h:first-child{margin-top:0}
.gv-cp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:18px 6px}
.gv-cp-cell{display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 2px 4px;border:none;border-radius:14px;background:none;cursor:pointer;font-family:${OUTFIT};color:${INK};text-align:center;transition:transform 120ms ease,background-color 140ms ease}
.gv-cp-cell:hover{background:#F6F6F4}
.gv-cp-cell:active{transform:scale(0.97)}
.gv-cp-disc{position:relative;width:${DISC}px;height:${DISC}px;margin-bottom:5px;border-radius:999px;transition:box-shadow 140ms ease}
.gv-cp-on .gv-cp-disc{box-shadow:0 0 0 3px #FFFFFF,0 0 0 6px ${FOREST}}
.gv-cp-tick{position:absolute;top:-5px;right:-5px;width:26px;height:26px;border-radius:999px;background:${FOREST};color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;border:2px solid #FFFFFF;transform:scale(0);transition:transform 160ms cubic-bezier(0.2,0.8,0.2,1)}
.gv-cp-on .gv-cp-tick{transform:scale(1)}
.gv-cp-name{font-size:13.5px;font-weight:700;line-height:1.2;overflow-wrap:anywhere}
.gv-cp-full{font-size:11.5px;line-height:1.3;color:${INK_SOFT};overflow-wrap:anywhere}
.gv-cp-date{font-size:11.5px;line-height:1.3;font-weight:600;color:${INK}}
.gv-cp-place{display:inline-flex;align-items:center;justify-content:center;gap:5px;font-size:11.5px;line-height:1.3;color:${INK_SOFT};overflow-wrap:anywhere}
.gv-cp-open{font-size:11px;line-height:1.3;font-weight:700;color:${FOREST}}
.gv-cp-skel{width:${DISC}px;height:${DISC}px;border-radius:999px;background:#ECECEA;margin:6px auto 8px;animation:gvCpPulse 1.1s ease-in-out infinite alternate}
.gv-cp-skel-line{height:10px;border-radius:5px;background:#ECECEA;margin:0 auto 6px;animation:gvCpPulse 1.1s ease-in-out infinite alternate}
.gv-cp-chosen{display:flex;flex-wrap:wrap;gap:8px}
.gv-cp-chip{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:3px 10px 3px 4px;border:1px solid ${HAIR};border-radius:999px;background:#FFFFFF;font-family:${OUTFIT};font-size:13px;font-weight:600;color:${INK};cursor:pointer;text-align:left;overflow-wrap:anywhere}
.gv-cp-chip:hover{border-color:${INK}}
@keyframes gvCpPulse{from{opacity:1}to{opacity:0.55}}
@media (prefers-reduced-motion:reduce){.gv-cp-cell,.gv-cp-tick,.gv-cp-disc{transition:none}.gv-cp-skel,.gv-cp-skel-line{animation:none}}
@media (max-width:743px){.gv-cp-scroll{max-height:none;overflow:visible}}
`;

function shortName(c: PickConference): string {
  return (c.acronym ?? '').trim() || c.full_name;
}

function dateLine(c: PickConference): string {
  if (hasNoDates(c)) return DATES_TO_BE_DECIDED;
  return formatConferenceDates(c.start_date, c.end_date, { fallback: DATES_TO_BE_DECIDED });
}

function Cell({ c, on, onToggle }: { c: PickConference; on: boolean; onToggle: () => void }) {
  const short = shortName(c);
  const place = pickPlace(c);
  const showFull = short !== c.full_name;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={`${c.full_name}, ${dateLine(c)}${place ? `, ${place}` : ''}`}
      className={`gv-cp-cell${on ? ' gv-cp-on' : ''} ${FOCUS}`}
      onClick={onToggle}
    >
      <span className="gv-cp-disc">
        <LogoDisc src={conferenceImageSrc(c, 'logo', c.logo_url)} alt="" size={DISC} fallbackText={short.slice(0, 3)} />
        <span className="gv-cp-tick" aria-hidden><Check size={14} strokeWidth={3.2} /></span>
      </span>
      <span className="gv-cp-name">{short}</span>
      {showFull && <span className="gv-cp-full">{c.full_name}</span>}
      <span className="gv-cp-date">{dateLine(c)}</span>
      {place && (
        <span className="gv-cp-place">
          {c.country && <CircleFlag country={c.country} size={14} decorative />}
          <span>{place}</span>
        </span>
      )}
      {c.open && !c.past && <span className="gv-cp-open">Applications open</span>}
      {c.listed_by === 'gavelling' && <NotOnGavellingMark size="xs" />}
    </button>
  );
}

function Skeleton() {
  return (
    <div className="gv-cp-grid" aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i}>
          <div className="gv-cp-skel" />
          <div className="gv-cp-skel-line" style={{ width: 70 }} />
          <div className="gv-cp-skel-line" style={{ width: 92 }} />
        </div>
      ))}
    </div>
  );
}

export default function ConferencePicker({
  countryNames, chosen, onToggle, onLoadFailed,
}: {
  /** The countries the person said they do MUN in, as conferences store them. */
  countryNames: string[];
  chosen: PickConference[];
  onToggle: (c: PickConference) => void;
  /** The offer could not be read at all (the parent then lets the person move on). */
  onLoadFailed: (failed: boolean) => void;
}) {
  const [offer, setOffer] = useState<PickConference[] | null>(null);
  // Search results, kept with the term they answer: another term's rows never show.
  const [found, setFound] = useState<{ term: string; rows: PickConference[] } | null>(null);
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const searchSeq = useRef(0);
  const namesKey = countryNames.join('|');

  useEffect(() => {
    let cancelled = false;
    void fetchPickSuggestions(supabaseAuthClient, namesKey ? namesKey.split('|') : []).then((rows) => {
      if (cancelled) return;
      setOffer(rows ?? []);
      setFailed(rows === null);
      onLoadFailed(rows === null);
    });
    return () => { cancelled = true; };
  }, [namesKey, attempt, onLoadFailed]);

  const term = query.trim();
  useEffect(() => {
    if (term.length < 2) return;
    const seq = ++searchSeq.current;
    const id = window.setTimeout(() => {
      void fetchPickSuggestions(supabaseAuthClient, namesKey ? namesKey.split('|') : [], term).then((rows) => {
        if (seq === searchSeq.current) setFound({ term, rows: rows ?? [] });
      });
    }, 280);
    return () => window.clearTimeout(id);
  }, [term, namesKey]);

  const results = found && found.term === term ? found.rows : null;

  const chosenIds = useMemo(() => new Set(chosen.map((c) => c.id)), [chosen]);

  const sections = useMemo(() => {
    const list = offer ?? [];
    return [
      { title: 'Recommended for You', rows: list.filter((c) => !c.past && (c.tier ?? 4) <= 3) },
      { title: 'More Conferences', rows: list.filter((c) => !c.past && (c.tier ?? 4) > 3) },
      { title: 'Been to Any of These?', rows: list.filter((c) => c.past) },
    ].filter((s) => s.rows.length > 0);
  }, [offer]);

  const grid = (rows: PickConference[]) => (
    <div className="gv-cp-grid">
      {rows.map((c) => <Cell key={c.id} c={c} on={chosenIds.has(c.id)} onToggle={() => onToggle(c)} />)}
    </div>
  );

  return (
    <>
      <style>{CSS}</style>
      <FloatInput id="gv-q-conference" label="Search conferences" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
      {chosen.length > 0 && (
        <div className="gv-cp-chosen" aria-label="Your picks">
          {chosen.map((c) => (
            <button key={c.id} type="button" className={`gv-cp-chip ${FOCUS}`} onClick={() => onToggle(c)} aria-label={`Remove ${c.full_name}`}>
              <LogoDisc src={conferenceImageSrc(c, 'logo', c.logo_url)} alt="" size={26} fallbackText={shortName(c).slice(0, 2)} />
              <span>{shortName(c)}</span>
              <X size={13} strokeWidth={2.4} aria-hidden />
            </button>
          ))}
        </div>
      )}
      <div className="gv-cp-scroll">
        {term.length >= 2 ? (
          results === null ? <Skeleton /> : results.length > 0 ? grid(results) : (
            <p className="gv-hint" style={{ padding: '10px 4px' }}>No conference matches that. You can add it to your MUN CV later.</p>
          )
        ) : offer === null ? <Skeleton /> : failed ? (
          <p className="gv-hint" style={{ padding: '10px 4px' }}>
            We could not load conferences. <TextButton onClick={() => { setOffer(null); setAttempt((n) => n + 1); }}>Try again</TextButton>
          </p>
        ) : (
          sections.map((s) => (
            <div key={s.title}>
              <h3 className="gv-cp-h">{s.title}</h3>
              {grid(s.rows)}
            </div>
          ))
        )}
      </div>
    </>
  );
}
