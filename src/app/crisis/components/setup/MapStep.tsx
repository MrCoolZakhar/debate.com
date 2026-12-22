'use client';
// Gavelling Crisis set-up: "Choose Your Map" (owner, 14 Dec 2026). No quick starts: the year is the whole choice. Either the world in a year (a slider over the years the
// data step has made, borders changing as it moves, a name on hover) or the organiser's own picture framed over the world.
// Saves `settings.baseMap` through patchSettings; WarMap reads it (map/baseMap.ts). The preview is a small MapLibre map with
// the crisis palette, so nothing here adds a heavy dependency.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import { Check, Globe2, ImageUp, TriangleAlert } from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { crisisError, loadMap, patchSettings, uploadCrisisFile } from '@/lib/crisis/api';
import { WORLD_BOUNDS, type ViewBounds } from '@/lib/crisis/mapPresets';
import { readBaseMap, type BaseMap } from '@/lib/crisis/types';
import { Btn, CK } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { SRC_COUNTRIES, BLANK_STYLE, FOREST, LAND, LAND_LINE } from '../map/mapStyle';
import { MODERN_WORLD_FILE, loadWorldData } from '../map/mapData';
import { setCustomMap } from '../map/baseMap';

type Mode = 'year' | 'custom';
type Bounds = [number, number, number, number];

interface YearEntry { year: number; file: string; source: string; attribution: string }

const MODERN_YEAR = 2026;
const MODERN_ENTRY: YearEntry = { year: MODERN_YEAR, file: MODERN_WORLD_FILE, source: 'Natural Earth', attribution: '' };
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const L_FILL = 'prev-fill';
const L_LINE = 'prev-line';
const L_HI = 'prev-hi';
// The world as a chart (round 2, owner, 14 Dec 2026): the whole world from 60 degrees south to 80 degrees north, like a Robinson-style wall chart that
// leaves out the empty poles. In Mercator that frame is 360 degrees wide and about 3.75 radians tall, so the box is always that shape: the whole
// world fits on screen at any size (narrower is fine) and is never cut off.
const CHART_BOUNDS: ViewBounds = [-180, -60, 180, 80];
const CHART_RATIO = (2 * Math.PI) / (Math.log(Math.tan(Math.PI / 4 + (80 * Math.PI) / 360)) - Math.log(Math.tan(Math.PI / 4 - (60 * Math.PI) / 360)));
const toView = (b: ViewBounds): [[number, number], [number, number]] => [[b[0], b[1]], [b[2], b[3]]];

/** The years the data step made (public/crisis/basemaps/index.json), plus today. A missing or empty file leaves only today. */
async function loadYears(): Promise<YearEntry[]> {
  const out: YearEntry[] = [];
  try {
    const r = await fetch('/crisis/basemaps/index.json');
    if (r.ok) {
      const j = (await r.json()) as { years?: Array<Partial<YearEntry>> };
      for (const e of j.years ?? []) {
        if (typeof e.year !== 'number' || !Number.isFinite(e.year) || e.year === MODERN_YEAR || typeof e.file !== 'string') continue;
        out.push({ year: e.year, file: e.file, source: e.source ?? '', attribution: e.attribution ?? '' });
      }
    }
  } catch { /* no years yet: only today shows */ }
  out.sort((a, b) => a.year - b.year);
  return [...out, MODERN_ENTRY];
}

export default function MapStep({ onContinue }: { onContinue: () => void }) {
  const { ref, core, settings, reloadCore } = useCrisis();
  const saved = settings.baseMap;
  const [mode, setMode] = useState<Mode>(saved.kind === 'custom' ? 'custom' : 'year');
  const [years, setYears] = useState<YearEntry[] | null>(null);
  const [year, setYear] = useState<number>(saved.kind === 'year' ? saved.year : MODERN_YEAR);
  // The custom picture: a local copy to show at once, the stored address once uploaded, the frame once placed.
  const [localUrl, setLocalUrl] = useState<string | null>(saved.kind === 'custom' ? saved.imageUrl : null);
  const [uploaded, setUploaded] = useState<string | null>(saved.kind === 'custom' ? saved.imageUrl : null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [ratio, setRatio] = useState<number>(1.6);
  const [placed, setPlaced] = useState<Bounds | null>(saved.kind === 'custom' ? saved.bounds : null);
  const [opacity, setOpacity] = useState<number>(saved.kind === 'custom' ? saved.opacity ?? 0.9 : 0.9);
  // Where the map opens (kept as it was saved; null = the whole world).
  const view: ViewBounds | null = settings.mapStartView;
  const [saving, setSaving] = useState(false);
  const [owned, setOwned] = useState<number | null>(null);
  const mapRef = useRef<MLMap | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const localObjectUrl = useRef<string | null>(null);

  useEffect(() => {
    let off = false;
    void loadYears().then((y) => { if (!off) setYears(y); });
    return () => { off = true; };
  }, []);
  useEffect(() => () => { if (localObjectUrl.current) URL.revokeObjectURL(localObjectUrl.current); }, []);

  const list = years ?? [MODERN_ENTRY];
  const hasYears = list.length > 1;
  // A saved year the files no longer list falls back to today.
  const entry = list.find((e) => e.year === year) ?? MODERN_ENTRY;

  // What would be saved, and whether it differs from what the crisis has now.
  const choice = useMemo<BaseMap | null>(() => {
    if (mode === 'year') {
      return entry.year === MODERN_YEAR ? { kind: 'modern' } : { kind: 'year', year: entry.year, file: entry.file, ...(entry.attribution ? { attribution: entry.attribution } : {}) };
    }
    if (!uploaded || !placed) return null;
    return { kind: 'custom', imageUrl: uploaded, bounds: placed, opacity };
  }, [mode, entry, uploaded, placed, opacity]);
  const differs = !!choice && JSON.stringify(choice) !== JSON.stringify(saved);
  // A picture has its own frame, so only a year or today's world keeps a start view.
  const viewChoice: ViewBounds | null = mode === 'year' ? view : null;
  const viewDiffers = JSON.stringify(viewChoice) !== JSON.stringify(settings.mapStartView);

  // Countries already given to cabinets would not match another map: read them once, only when the choice changes.
  useEffect(() => {
    if (!differs || owned !== null) return;
    let off = false;
    void loadMap(ref).then((m) => { if (!off) setOwned(m.regions.filter((r) => r.owner_cabinet_id).length); }).catch(() => { if (!off) setOwned(0); });
    return () => { off = true; };
  }, [differs, owned, ref]);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    if (!IMAGE_TYPES.includes(file.type)) { setUploadError('Use a PNG, JPG or WebP image.'); return; }
    if (file.size > MAX_IMAGE_BYTES) { setUploadError('The image is over 10 MB.'); return; }
    if (localObjectUrl.current) URL.revokeObjectURL(localObjectUrl.current);
    const url = URL.createObjectURL(file);
    localObjectUrl.current = url;
    const img = new Image();
    img.onload = () => { if (img.naturalWidth && img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight); };
    img.src = url;
    setLocalUrl(url); setUploaded(null); setPlaced(null);
    setUploading(true);
    try {
      const res = await uploadCrisisFile(ref, file);
      if (localObjectUrl.current !== url) return; // another picture was picked meanwhile
      setUploaded(res.url);
    } catch (e) {
      if (localObjectUrl.current === url) setUploadError(crisisError(e, 'Could not upload the image. Try again.'));
    } finally {
      if (localObjectUrl.current === url) setUploading(false);
    }
  };

  const place = () => {
    const m = mapRef.current;
    if (!m) return;
    const b = m.getBounds();
    const lat = (n: number) => Math.max(-85.05, Math.min(85.05, n));
    setPlaced([round(b.getWest()), round(lat(b.getSouth())), round(b.getEast()), round(lat(b.getNorth()))]);
  };

  const save = async () => {
    if (!choice || saving) return;
    setSaving(true);
    try {
      // The step counts as done once a baseMap is stored, so a crisis that never had one stores its choice even when it is today's world.
      const stored = (core.crisis.settings as { baseMap?: unknown }).baseMap;
      if (differs || !stored || viewDiffers) {
        await patchSettings(ref, { ...(differs || !stored ? { baseMap: readBaseMap(choice) } : {}), ...(viewDiffers ? { mapStartView: viewChoice } : {}) });
      }
      await reloadCore();
      onContinue();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not save the map. Try again.'), 'crisis-basemap');
    } finally {
      setSaving(false);
    }
  };

  const canContinue = mode === 'year' ? !!choice : !!choice && !uploading;
  const framing = mode === 'custom' && !!localUrl && !placed;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: 'calc(100dvh - 220px)', minHeight: 430, fontFamily: CK.font, color: CK.ink }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0, fontSize: 'clamp(26px, 2.4vw, 36px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1 }}>Choose Your Map</h1>
        <div role="radiogroup" aria-label="Map choice" style={{ display: 'flex', gap: 10 }}>
          <ChoiceCard on={mode === 'year'} onPick={() => setMode('year')} Icon={Globe2} label="World by year" />
          <ChoiceCard on={mode === 'custom'} onPick={() => setMode('custom')} Icon={ImageUp} label="Your own map" />
        </div>
      </div>

      {mode === 'year' && (
        hasYears
          ? <YearSlider years={list} year={entry.year} onChange={setYear} />
          : <div style={{ fontSize: 13, color: CK.inkSoft, background: CK.well, borderRadius: 12, padding: '8px 12px' }}>More years coming soon. For now the world is shown as it is today.</div>
      )}

      {mode === 'custom' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minHeight: 36 }}>
          <input ref={fileInput} type="file" accept={IMAGE_TYPES.join(',')} hidden onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = ''; }} />
          <Btn tone={localUrl ? 'ghost' : 'green'} size="sm" icon={<ImageUp size={14} strokeWidth={1.5} />} onClick={() => fileInput.current?.click()}>
            {localUrl ? 'Choose another image' : 'Upload your map'}
          </Btn>
          {!localUrl && <span style={{ fontSize: 13, color: CK.inkSoft }}>PNG, JPG or WebP, up to 10 MB.</span>}
          {uploading && <span style={{ fontSize: 13, color: CK.inkSoft }}>Uploading</span>}
          {uploadError && <span style={{ fontSize: 13, color: CK.danger, fontWeight: 600 }}>{uploadError}</span>}
          {framing && !uploading && <span style={{ fontSize: 13, color: CK.inkSoft }}>Move and zoom the world until it lines up with your picture, then place it.</span>}
          {localUrl && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 700, color: CK.inkSoft, marginLeft: 'auto' }}>
              Opacity
              <input type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} style={{ width: 130, accentColor: FOREST }} aria-label="Picture opacity" />
            </label>
          )}
          {localUrl && (placed
            ? <Btn tone="ghost" size="sm" onClick={() => setPlaced(null)}>Frame again</Btn>
            : <Btn size="sm" icon={<Check size={14} strokeWidth={1.5} />} disabled={uploading || !uploaded} onClick={place}>Place it here</Btn>)}
        </div>
      )}

      {differs && !!owned && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: CK.inkSoft, background: 'rgba(182,135,31,0.14)', borderRadius: 12, padding: '8px 12px' }}>
          <TriangleAlert size={16} strokeWidth={1.5} color={CK.goldDeep} style={{ flexShrink: 0 }} />
          Some countries are already given to cabinets. They may not match this map.
        </div>
      )}

      <PreviewMap
        file={mode === 'year' ? entry.file : MODERN_WORLD_FILE}
        hover={mode === 'year'}
        custom={mode === 'custom' && localUrl ? { url: localUrl, ratio, opacity, bounds: placed } : null}
        attribution={mode === 'year' ? entry.attribution : ''}
        view={viewChoice}
        mapRef={mapRef}
      />

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Btn disabled={!canContinue || saving} onClick={() => void save()}>{saving ? 'Saving' : 'Continue'}</Btn>
      </div>
    </div>
  );
}

function round(n: number): number { return Math.round(n * 1e4) / 1e4; }

// ─────────── The two ways to choose a map ───────────

function ChoiceCard({ on, onPick, Icon, label }: { on: boolean; onPick: () => void; Icon: typeof Globe2; label: string }) {
  return (
    <button
      type="button" role="radio" aria-checked={on} onClick={onPick}
      className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.98] transition-transform"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 10, border: 0, cursor: 'pointer', borderRadius: 16, padding: '11px 18px', fontFamily: CK.font,
        fontSize: 14.5, fontWeight: 800, whiteSpace: 'nowrap', background: on ? CK.forest : CK.card, color: on ? '#fff' : CK.ink,
        boxShadow: on ? CK.shadowSm : `inset 0 0 0 1.5px ${CK.hair}`,
      }}
    >
      <Icon size={20} strokeWidth={1.5} aria-hidden />{label}
    </button>
  );
}

// ─────────── The year slider ───────────

function YearSlider({ years, year, onChange }: { years: YearEntry[]; year: number; onChange: (y: number) => void }) {
  const min = years[0].year;
  const max = years[years.length - 1].year;
  const span = Math.max(1, max - min);
  const pct = (y: number) => ((y - min) / span) * 100;
  const snap = (v: number) => years.reduce((best, e) => (Math.abs(e.year - v) < Math.abs(best.year - v) ? e : best), years[0]).year;
  // Labels are thinned so two never touch; the ticks stay for every year there is a map.
  const labelled = useMemo(() => {
    const out = new Set<number>([min, max]);
    let last = pct(min);
    for (const e of years) {
      const p = pct(e.year);
      if (p - last >= 7 && pct(max) - p >= 7) { out.add(e.year); last = p; }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [years]);
  const step = (dir: 1 | -1) => {
    const i = years.findIndex((e) => e.year === year);
    const next = years[Math.max(0, Math.min(years.length - 1, i + dir))];
    onChange(next.year);
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
      <div aria-live="polite" style={{ fontSize: 'clamp(30px, 3vw, 44px)', fontWeight: 800, letterSpacing: '-0.02em', color: CK.forest, minWidth: 108, fontVariantNumeric: 'tabular-nums' }}>{year}</div>
      <div style={{ flex: 1, minWidth: 0, padding: '0 10px' }}>
        <div style={{ position: 'relative', height: 26 }}>
          <input
            type="range" min={min} max={max} step={1} value={year}
            aria-label="Year" aria-valuetext={String(year)}
            onChange={(e) => onChange(snap(Number(e.target.value)))}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); step(1); }
              if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); step(-1); }
            }}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{ position: 'absolute', inset: 0, width: '100%', margin: 0, accentColor: FOREST, cursor: 'pointer' }}
          />
        </div>
        <div style={{ position: 'relative', height: 22 }}>
          {years.map((e) => (
            <span key={e.year} aria-hidden style={{ position: 'absolute', left: `${pct(e.year)}%`, top: 0, width: 1, height: labelled.has(e.year) ? 7 : 4, background: CK.muted, transform: 'translateX(-50%)' }} />
          ))}
          {years.filter((e) => labelled.has(e.year)).map((e) => (
            <button
              key={e.year} type="button" onClick={() => onChange(e.year)}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
              style={{ position: 'absolute', left: `${pct(e.year)}%`, top: 8, transform: 'translateX(-50%)', border: 0, background: 'transparent', padding: '0 2px', fontSize: 11.5, fontWeight: e.year === year ? 800 : 600, color: e.year === year ? CK.forest : CK.muted, cursor: 'pointer', fontFamily: CK.font, fontVariantNumeric: 'tabular-nums' }}
            >
              {e.year}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─────────── The preview map ───────────

interface CustomPreview { url: string; ratio: number; opacity: number; bounds: Bounds | null }

function PreviewMap({ file, hover, custom, attribution, view, mapRef }: {
  file: string; hover: boolean; custom: CustomPreview | null; attribution: string; view: ViewBounds | null; mapRef: React.MutableRefObject<MLMap | null>;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const hoverRef = useRef(hover);
  const loadedFile = useRef<string | null>(null);
  const fileRef = useRef(file);
  const viewRef = useRef(view);
  useEffect(() => { hoverRef.current = hover; fileRef.current = file; viewRef.current = view; });

  // The map's box: all the room there is, or, while a picture is framed, the picture's own shape so it is never stretched.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const ratio = custom ? custom.ratio : CHART_RATIO;
      const w = Math.min(r.width, r.height * ratio);
      setBox({ w: Math.floor(w), h: Math.floor(w / ratio) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [custom?.ratio, !!custom]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { mapRef.current?.resize(); }, [box, mapRef]);

  // Start the map once.
  useEffect(() => {
    let cancelled = false;
    let map: MLMap | null = null;
    (async () => {
      try {
        const first = fileRef.current;
        const [ml, w] = await Promise.all([import('maplibre-gl'), loadWorldData(first)]);
        if (cancelled || !host.current) return;
        ml.setWorkerUrl(`${window.location.origin}/maplibre/maplibre-gl-worker.mjs`);
        map = new ml.Map({
          container: host.current, style: BLANK_STYLE, bounds: toView(viewRef.current ?? CHART_BOUNDS), fitBoundsOptions: { padding: 0 },
          minZoom: 0, maxZoom: 8, renderWorldCopies: false, attributionControl: false, dragRotate: false, pitchWithRotate: false, maxPitch: 0,
        });
        map.touchZoomRotate.disableRotation();
        const m = map;
        mapRef.current = m;
        m.on('load', () => {
          if (cancelled) return;
          m.addSource(SRC_COUNTRIES, { type: 'geojson', data: w.collection, promoteId: 'key' });
          m.addLayer({ id: L_FILL, type: 'fill', source: SRC_COUNTRIES, paint: { 'fill-color': ['case', ['boolean', ['feature-state', 'hi'], false], '#D5E1D7', LAND] } });
          m.addLayer({ id: L_LINE, type: 'line', source: SRC_COUNTRIES, layout: { 'line-join': 'round' }, paint: { 'line-color': LAND_LINE, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 6, 1.3] } });
          m.addLayer({ id: L_HI, type: 'line', source: SRC_COUNTRIES, layout: { 'line-join': 'round' }, paint: { 'line-color': FOREST, 'line-width': 1.8, 'line-opacity': ['case', ['boolean', ['feature-state', 'hi'], false], 1, 0] } });
          loadedFile.current = first;
          setReady(true);
        });
        let current: string | null = null;
        const clear = () => {
          if (current !== null) { try { m.setFeatureState({ source: SRC_COUNTRIES, id: current }, { hi: false }); } catch { /* style not ready */ } }
          current = null; setName(null);
        };
        m.on('mousemove', (e: MapMouseEvent) => {
          if (!hoverRef.current) { if (current !== null) clear(); return; }
          if (tip.current) tip.current.style.transform = `translate(${e.point.x + 14}px, ${e.point.y + 16}px)`;
          const f = m.queryRenderedFeatures(e.point, { layers: [L_FILL] })[0];
          const key = f ? String(f.properties?.key ?? '') : null;
          if (!key) { if (current !== null) clear(); return; }
          if (key === current) return;
          if (current !== null) m.setFeatureState({ source: SRC_COUNTRIES, id: current }, { hi: false });
          current = key;
          m.setFeatureState({ source: SRC_COUNTRIES, id: key }, { hi: true });
          setName(String(f.properties?.name ?? ''));
        });
        m.getCanvas().addEventListener('mouseleave', clear);
      } catch (e) {
        if (!cancelled) setFailed(crisisError(e, 'The map could not load. Try reloading the page.'));
      }
    })();
    return () => { cancelled = true; if (map) map.remove(); mapRef.current = null; };
  }, [mapRef]);

  // Another year: swap the borders in place.
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || loadedFile.current === file) return;
    let off = false;
    void loadWorldData(file).then((w) => {
      if (off) return;
      loadedFile.current = file;
      (m.getSource(SRC_COUNTRIES) as { setData?: (d: unknown) => void } | undefined)?.setData?.(w.collection);
      setName(null);
    }).catch(() => { if (!off) setFailed('That year could not load. Try another.'); });
    return () => { off = true; };
  }, [file, ready, mapRef]);

  // A placed picture sits on the world itself; before that it floats over the map as an overlay (below).
  const boundsKey = custom?.bounds ? custom.bounds.join(',') : '';
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    try {
      if (custom?.bounds) setCustomMap(m, { kind: 'custom', imageUrl: custom.url, bounds: custom.bounds, opacity: custom.opacity }, L_LINE);
      else setCustomMap(m, { kind: 'modern' });
    } catch { /* the next change runs it again */ }
  }, [ready, boundsKey, custom?.url, custom?.opacity]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back to the start view (the whole world unless a preset chose one) when the choice changes between a year and a picture,
  // and whenever a preset picks another view.
  const isCustom = !!custom;
  const boxW = box?.w ?? 0;
  const boxH = box?.h ?? 0;
  const viewKey = view ? view.join(',') : '';
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    m.resize();
    // A year shows the chart frame (or the preset's view) right to the edges; a picture being framed starts from the whole world.
    m.fitBounds(toView(isCustom ? WORLD_BOUNDS : viewRef.current ?? CHART_BOUNDS), { padding: isCustom ? 6 : 0, animate: false });
    // The box changing size (a window resize, another shape) refits too, so the world is never cut off.
  }, [ready, isCustom, viewKey, boxW, boxH, mapRef]);

  return (
    <div ref={wrap} style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div
        style={{ position: 'relative', width: box?.w ?? '100%', height: box?.h ?? '100%', borderRadius: 18, overflow: 'hidden', background: '#E1E6E7', boxShadow: CK.shadow }}
      >
        <div ref={host} style={{ position: 'absolute', inset: 0 }} />
        {custom && !custom.bounds && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={custom.url} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'fill', opacity: custom.opacity, pointerEvents: 'none' }} />
        )}
        {hover && (
          <div ref={tip} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', visibility: name ? 'visible' : 'hidden', background: CK.forest, color: '#fff', borderRadius: 8, padding: '4px 9px', fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', boxShadow: CK.shadowSm, zIndex: 3 }}>
            {name}
          </div>
        )}
        {attribution && (
          <div style={{ position: 'absolute', left: 8, bottom: 8, zIndex: 3, padding: '3px 8px', borderRadius: 8, background: 'rgba(255,255,255,0.82)', fontSize: 10.5, fontWeight: 600, color: '#6B6256', pointerEvents: 'none' }}>{attribution}</div>
        )}
        {!ready && !failed && <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,#E1E6E7,#EEF1F1,#E1E6E7)' }} />}
        {failed && <div role="alert" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 14, color: CK.danger, fontWeight: 600, padding: 16, textAlign: 'center' }}>{failed}</div>}
      </div>
    </div>
  );
}
