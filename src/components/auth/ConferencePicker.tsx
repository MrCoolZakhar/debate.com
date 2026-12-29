'use client';

// The conference picker of the sign-up step (owner: Peter, 19 Dec 2026;
// redesigned 20 Dec 2026 from his notes: it was cramped, too wordy, long names
// spilled out, and it never said whether a pick was "been to" or "want to go").
//
// Two tabs, Want to go and Been to, so every pick says which it is. Each
// conference is a logo circle with ONE name (the acronym with its edition year,
// or the full name with its year when there is no acronym) and ONE line: the
// dates and a round flag with the city. Nothing else. A name we do not list is
// typed in the search box and added with Enter.
//
// What is offered, and in which order (WorldMUN, then the person's own country,
// then spotlights, then their continent), is the database's call
// (src/lib/conferencePicks.ts). This component draws, searches and reports
// presses; ConferencePickStep owns the chosen list and the save.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CornerDownLeft, X } from 'lucide-react';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { LogoDisc } from '@/components/LogoDisc';
import { CircleFlag } from '@/components/CircleFlag';
import { conferenceImageSrc } from '@/lib/listingImage';
import { conferenceLabels } from '@/lib/conferenceLabels';
import { DATES_TO_BE_DECIDED, formatConferenceDates, hasNoDates } from '@/lib/conferenceDates';
import {
  fetchPickSuggestions, typedKey, type ChosenPick, type PickConference, type PickKind,
} from '@/lib/conferencePicks';
import { FOCUS, FOREST, INK, INK_SOFT, HAIR, OUTFIT, TextButton } from './authModalKit';

const DISC = 76;

const CSS = `
.gv-cp-top{display:grid;grid-template-columns:minmax(0,340px) minmax(0,1fr);gap:12px}
.gv-cp-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:14px;background:#F3ECDD}
.gv-cp-tab{display:flex;align-items:center;justify-content:center;gap:8px;height:44px;border:none;border-radius:11px;background:transparent;font-family:${OUTFIT};font-size:15px;font-weight:600;color:${INK_SOFT};cursor:pointer;transition:background-color 160ms ease,color 160ms ease,box-shadow 160ms ease}
.gv-cp-tab[aria-selected="true"]{background:#FFFFFF;color:${INK};box-shadow:0 1px 3px rgba(0,0,0,0.12)}
.gv-cp-count{min-width:22px;height:22px;padding:0 7px;border-radius:999px;background:${FOREST};color:#FFFFFF;font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums}
.gv-cp-search{position:relative}
.gv-cp-search input{display:block;width:100%;box-sizing:border-box;height:52px;padding:0 16px;border:1.5px solid #CFC4B0;border-radius:14px;background:#FFFFFF;font-family:${OUTFIT};font-size:16px;color:${INK};outline:none;transition:border-color 140ms ease,box-shadow 140ms ease}
.gv-cp-search input:focus{border-color:${INK};box-shadow:inset 0 0 0 1px ${INK}}
.gv-cp-search input::placeholder{color:${INK_SOFT}}
.gv-cp-chosen{display:flex;flex-wrap:wrap;gap:8px}
.gv-cp-chip{display:inline-flex;align-items:center;gap:7px;min-height:36px;padding:3px 11px 3px 4px;border:1px solid ${INK};border-radius:999px;background:#FFFFFF;font-family:${OUTFIT};font-size:13.5px;font-weight:600;color:${INK};cursor:pointer;text-align:left;overflow-wrap:anywhere}
.gv-cp-chip:hover{background:#F6F6F4}
.gv-cp-scroll{max-height:clamp(240px,calc(100dvh - 400px),560px);overflow-y:auto;margin:0 -8px;padding:6px 8px 4px;overscroll-behavior:contain}
.gv-cp-h{margin:16px 0 12px;font-family:${OUTFIT};font-size:15px;font-weight:700;color:${INK}}
.gv-cp-h:first-child{margin-top:2px}
.gv-cp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:22px 10px}
.gv-cp-cell{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;padding:8px 6px 6px;border:none;border-radius:16px;background:none;cursor:pointer;font-family:${OUTFIT};color:${INK};text-align:center;transition:transform 120ms ease,background-color 140ms ease}
.gv-cp-cell:hover{background:#F6F6F4}
.gv-cp-cell:active{transform:scale(0.97)}
.gv-cp-disc{position:relative;width:${DISC}px;height:${DISC}px;margin-bottom:6px;border-radius:999px;transition:box-shadow 140ms ease}
.gv-cp-on .gv-cp-disc{box-shadow:0 0 0 3px #FFFFFF,0 0 0 6px ${FOREST}}
.gv-cp-tick{position:absolute;top:-4px;right:-4px;width:28px;height:28px;border-radius:999px;background:${FOREST};color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;border:2px solid #FFFFFF;transform:scale(0);transition:transform 160ms cubic-bezier(0.2,0.8,0.2,1)}
.gv-cp-on .gv-cp-tick{transform:scale(1)}
.gv-cp-mark{position:absolute;bottom:-2px;right:-2px;width:24px;height:24px;border-radius:999px;background:#FFFFFF;box-shadow:0 1px 3px rgba(0,0,0,0.18);display:inline-flex;align-items:center;justify-content:center}
.gv-cp-name{max-width:100%;font-weight:700;line-height:1.2;overflow-wrap:anywhere;text-wrap:balance}
.gv-cp-meta{display:inline-flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:4px 6px;max-width:100%;font-size:12.5px;line-height:1.35;color:${INK_SOFT};overflow-wrap:anywhere}
.gv-cp-meta b{font-weight:600;color:${INK}}
.gv-cp-add{display:flex;align-items:center;gap:10px;width:100%;margin-top:14px;padding:12px 14px;border:1px dashed ${HAIR};border-radius:12px;background:#FFFFFF;font-family:${OUTFIT};font-size:14.5px;color:${INK};cursor:pointer;text-align:left;overflow-wrap:anywhere}
.gv-cp-add:hover{border-color:${INK}}
.gv-cp-add kbd{margin-left:auto;display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border:1px solid ${HAIR};border-radius:6px;font-family:${OUTFIT};font-size:12px;color:${INK_SOFT}}
.gv-cp-skel{width:${DISC}px;height:${DISC}px;border-radius:999px;background:#ECECEA;margin:8px auto 10px;animation:gvCpPulse 1.1s ease-in-out infinite alternate}
.gv-cp-skel-line{height:11px;border-radius:6px;background:#ECECEA;margin:0 auto 7px;animation:gvCpPulse 1.1s ease-in-out infinite alternate}
@keyframes gvCpPulse{from{opacity:1}to{opacity:0.55}}
@media (prefers-reduced-motion:reduce){.gv-cp-cell,.gv-cp-tick,.gv-cp-disc,.gv-cp-tab{transition:none}.gv-cp-skel,.gv-cp-skel-line{animation:none}}
@media (max-width:743px){.gv-cp-top{grid-template-columns:1fr}.gv-cp-scroll{max-height:none;overflow:visible}.gv-cp-grid{grid-template-columns:repeat(auto-fill,minmax(130px,1fr))}}
`;

/** The one name on a card: acronym + edition year, else the full name + year. */
export function pickName(c: PickConference): string {
  return conferenceLabels(c).primary || c.full_name;
}

/** The chosen-list key of a card: the conference id, or the typed key of a known conference not on Gavelling. */
function pickKey(c: PickConference): string {
  return c.listed_by === 'catalog' ? typedKey(pickName(c)) : c.id;
}

/** Long names step down instead of spilling out (never cut with an ellipsis). */
function nameSize(name: string): number {
  const n = name.length;
  return n <= 16 ? 15.5 : n <= 26 ? 14.5 : n <= 42 ? 13.5 : 12.5;
}

function dateLine(c: PickConference): string {
  // A known conference that is not on Gavelling: its year is already in the name.
  if (c.listed_by === 'catalog') return '';
  if (hasNoDates(c)) return DATES_TO_BE_DECIDED;
  return formatConferenceDates(c.start_date, c.end_date, { fallback: DATES_TO_BE_DECIDED });
}

function Cell({ c, on, onToggle }: { c: PickConference; on: boolean; onToggle: () => void }) {
  const name = pickName(c);
  const city = (c.city ?? '').trim() || (c.country ?? '').trim();
  const listing = c.listed_by === 'gavelling';
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={`${c.full_name}${dateLine(c) ? `, ${dateLine(c)}` : ''}${city ? `, ${city}` : ''}${listing ? ', added by Gavelling' : ''}`}
      className={`gv-cp-cell${on ? ' gv-cp-on' : ''} ${FOCUS}`}
      onClick={onToggle}
    >
      <span className="gv-cp-disc">
        <LogoDisc src={conferenceImageSrc(c, 'logo', c.logo_url)} alt="" size={DISC} fallbackText={name.slice(0, 3)} />
        <span className="gv-cp-tick" aria-hidden><Check size={15} strokeWidth={3.2} /></span>
        {/* A Gavelling listing carries the gavel mark (CLAUDE.md, Listings). */}
        {listing && !on && (
          <span className="gv-cp-mark" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element -- a tiny static brand mark */}
            <img src="/gavelling-mark.webp" alt="" width={15} height={15} style={{ display: 'block' }} />
          </span>
        )}
      </span>
      <span className="gv-cp-name" style={{ fontSize: nameSize(name) }}>{name}</span>
      <span className="gv-cp-meta">
        {dateLine(c) && <b>{dateLine(c)}</b>}
        {city && (
          <span className="inline-flex items-center gap-1">
            {c.country && <CircleFlag country={c.country} size={14} decorative />}
            {city}
          </span>
        )}
      </span>
    </button>
  );
}

function Skeleton() {
  return (
    <div className="gv-cp-grid" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i}>
          <div className="gv-cp-skel" />
          <div className="gv-cp-skel-line" style={{ width: 84 }} />
          <div className="gv-cp-skel-line" style={{ width: 110 }} />
        </div>
      ))}
    </div>
  );
}

const TABS: { kind: PickKind; label: string }[] = [
  { kind: 'want', label: 'Want to go' },
  { kind: 'attended', label: 'Been to' },
];

export default function ConferencePicker({
  countryNames, chosen, onChange, onLoadFailed,
}: {
  /** The countries the person said they do MUN in, as conferences store them. */
  countryNames: string[];
  chosen: ChosenPick[];
  onChange: (next: ChosenPick[]) => void;
  /** The offer could not be read at all (the parent then lets the person move on). */
  onLoadFailed?: (failed: boolean) => void;
}) {
  const [tab, setTab] = useState<PickKind>('want');
  const [offers, setOffers] = useState<Partial<Record<PickKind, PickConference[] | 'failed'>>>({});
  const [found, setFound] = useState<{ key: string; rows: PickConference[] } | null>(null);
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  const searchSeq = useRef(0);
  const namesKey = countryNames.join('|');
  const names = useMemo(() => (namesKey ? namesKey.split('|') : []), [namesKey]);

  // Each tab's offer is read once, when it is first shown.
  const offer = offers[tab];
  useEffect(() => {
    if (offer !== undefined) return;
    let cancelled = false;
    void fetchPickSuggestions(supabaseAuthClient, names, tab).then((rows) => {
      if (cancelled) return;
      setOffers((p) => ({ ...p, [tab]: rows ?? 'failed' }));
      onLoadFailed?.(rows === null);
    });
    return () => { cancelled = true; };
  }, [offer, tab, names, attempt, onLoadFailed]);

  const term = query.trim();
  const searchKey = `${tab}|${term}`;
  useEffect(() => {
    if (term.length < 2) return;
    const seq = ++searchSeq.current;
    const id = window.setTimeout(() => {
      void fetchPickSuggestions(supabaseAuthClient, names, tab, term).then((rows) => {
        if (seq === searchSeq.current) setFound({ key: `${tab}|${term}`, rows: rows ?? [] });
      });
    }, 260);
    return () => window.clearTimeout(id);
  }, [term, tab, names]);
  const results = term.length >= 2 && found?.key === searchKey ? found.rows : null;

  const byKey = useMemo(() => new Map(chosen.map((c) => [c.key, c])), [chosen]);
  // Picks the offer already shows with a tick need no chip; typed and searched ones do.
  const shownKeys = new Set(Array.isArray(offer) ? offer.map(pickKey) : []);
  const mine = chosen.filter((c) => c.kind === tab && !shownKeys.has(c.key));
  const count = (k: PickKind) => chosen.filter((c) => c.kind === k).length;

  function toggle(c: PickConference) {
    const key = pickKey(c);
    const had = byKey.get(key);
    if (had && had.kind === tab) { onChange(chosen.filter((x) => x.key !== key)); return; }
    const next = chosen.filter((x) => x.key !== key);
    // A known conference that is not on Gavelling is saved as a typed name, "<acronym> <year>".
    if (c.listed_by === 'catalog') { onChange([...next, { key, kind: tab, name: pickName(c), conference: null }]); return; }
    const kind: PickKind = c.past ? 'attended' : tab;
    onChange([...next, { key, kind, name: c.full_name, conference: c }]);
  }

  /** Enter or the add row: a conference we do not list, as the person typed it. */
  function addTyped() {
    const name = term.replace(/\s+/g, ' ').slice(0, 120);
    if (name.length < 2) return;
    const key = typedKey(name);
    onChange([...chosen.filter((x) => x.key !== key), { key, kind: tab, name, conference: null }]);
    setQuery('');
  }

  const typedExists = byKey.has(typedKey(term));
  const exactMatch = (results ?? []).some((c) => [c.full_name, c.acronym, pickName(c)].some((n) => (n ?? '').trim().toLowerCase() === term.toLowerCase()));
  const canAdd = term.length >= 2 && results !== null && !exactMatch && !typedExists;

  const sections = useMemo(() => {
    if (!Array.isArray(offer)) return [];
    return [
      { title: 'Recommended for You', rows: offer.filter((c) => (c.tier ?? 4) <= 2) },
      { title: 'Nearby', rows: offer.filter((c) => c.tier === 3) },
      { title: 'More Conferences', rows: offer.filter((c) => (c.tier ?? 4) >= 4) },
    ].filter((s) => s.rows.length > 0);
  }, [offer]);

  const grid = (rows: PickConference[]) => (
    <div className="gv-cp-grid">
      {rows.map((c) => <Cell key={c.id} c={c} on={byKey.get(pickKey(c))?.kind === tab} onToggle={() => toggle(c)} />)}
    </div>
  );

  return (
    <>
      <style>{CSS}</style>
      <div className="gv-cp-top">
      <div className="gv-cp-tabs" role="tablist" aria-label="Which conferences">
        {TABS.map((t) => (
          <button
            key={t.kind}
            type="button"
            role="tab"
            aria-selected={tab === t.kind}
            className={`gv-cp-tab ${FOCUS}`}
            onClick={() => { setTab(t.kind); setQuery(''); }}
          >
            {t.label}
            {count(t.kind) > 0 && <span className="gv-cp-count">{count(t.kind)}</span>}
          </button>
        ))}
      </div>

      <div className="gv-cp-search">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (canAdd) addTyped(); } }}
          placeholder={tab === 'want' ? 'Search, or type your own' : 'Search conferences you have been to'}
          aria-label="Search conferences"
          autoComplete="off"
          enterKeyHint="done"
        />
      </div>
      </div>

      {mine.length > 0 && (
        <div className="gv-cp-chosen" aria-label={tab === 'want' ? 'Want to go' : 'Been to'}>
          {mine.map((c) => {
            const label = c.conference ? pickName(c.conference) : c.name;
            return (
              <button key={c.key} type="button" className={`gv-cp-chip ${FOCUS}`} onClick={() => onChange(chosen.filter((x) => x.key !== c.key))} aria-label={`Remove ${label}`}>
                {c.conference
                  ? <LogoDisc src={conferenceImageSrc(c.conference, 'logo', c.conference.logo_url)} alt="" size={28} fallbackText={label.slice(0, 2)} />
                  : <LogoDisc src={null} alt="" size={28} fallbackText={label.slice(0, 2)} />}
                <span>{label}</span>
                <X size={14} strokeWidth={2.4} aria-hidden />
              </button>
            );
          })}
        </div>
      )}

      <div className="gv-cp-scroll">
        {term.length >= 2 ? (
          results === null ? <Skeleton /> : (
            <>
              {results.length > 0 && grid(results)}
              {canAdd && (
                <button type="button" className={`gv-cp-add ${FOCUS}`} onClick={addTyped}>
                  <span>{results.length > 0 ? 'Not here? Add' : 'Add'} <b>{term}</b></span>
                  <kbd aria-hidden><CornerDownLeft size={12} strokeWidth={2} /> Enter</kbd>
                </button>
              )}
            </>
          )
        ) : offer === undefined ? <Skeleton /> : offer === 'failed' ? (
          <p className="gv-hint" style={{ padding: '10px 4px' }}>
            We could not load conferences. <TextButton onClick={() => { setOffers((p) => ({ ...p, [tab]: undefined })); setAttempt((n) => n + 1); }}>Try again</TextButton>
          </p>
        ) : sections.length === 0 ? (
          <p className="gv-hint" style={{ padding: '10px 4px' }}>Search for a conference, or type its name and press Enter.</p>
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
