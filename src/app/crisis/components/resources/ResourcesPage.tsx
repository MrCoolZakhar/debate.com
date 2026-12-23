'use client';
// Gavelling Crisis: resources. Typed counters per cabinet and per character, a reason on every change.
// Staff and chairs see everything; delegates see what the database lets them (their cabinet and themselves).

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutTemplate, Ruler } from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { crisisError, loadResourceLastChanges, loadResources } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { useCrisisLive, useThrottledRead } from '@/lib/crisis/live';
import { bigTypes, FORCE_FAMILIES, forceOf, forcesOnMap, mosaic, type MapUnitRow } from '@/lib/crisis/forces';
import { isFromMap, isPie } from '@/lib/crisis/resourceKinds';
import type { Resource, ResourceType } from '@/lib/crisis/types';
import { Avatar, Btn, Card, CK, Skeleton, cabinetTint } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import ChangeStrip, { type LogRow } from './ChangeStrip';
import EditResourceTypes from './EditResourceTypes';
import ResourceTemplates from './ResourceTemplates';
import PieCard from './PieCard';
import ForcesBand, { MapForce } from './ForcesBand';
import { loadMapUnits } from './resourceApi';
import { EmptyPie } from './SharePie';
import ResourceTile, { type LastChange } from './ResourceTile';
import { useResourceSeries } from './ResourceSpark';
import { serverNow } from '@/lib/serverClock';

// From 1100px the page is EXACTLY the screen under the top bar and never scrolls (the same height maths as Crisis Command): the change
// log is one row at the top, then the pies in a column with room for three (more scroll inside the column), then the cabinets. In a cabinet
// the sizes differ on purpose (lib/crisis/forces.ts, mosaic): a wide pinned one, a tall one, small ones beside it, and the forces in a band
// at the bottom. Every cabinet has the same layout, so the same place in two cards is the same resource. Below 1100px everything stacks.
const PAGE_CSS = `
.res-page { padding-bottom: 24px; }
.res-row { display: flex; flex-direction: column; gap: 12px; }
.res-cabs { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); min-width: 0; }
.res-scroll { display: flex; flex-direction: column; gap: 10px; padding: 12px; min-height: 0; }
.res-tiles { display: grid; gap: 10px; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 1fr; grid-auto-flow: dense; }
.res-tiles:has(.res-t-open) { grid-auto-rows: auto; }
.res-t { min-height: 104px; }
.res-mosaic { display: grid; gap: 10px; grid-template-columns: repeat(5, minmax(0, 1fr)); grid-auto-rows: minmax(34px, auto); grid-auto-flow: dense; }
.res-mosaic .res-t { min-height: 0; }
.res-t[data-look="tall"] .res-t-main { flex-direction: column; align-items: stretch; gap: 10px; }
.res-t[data-look="tall"] .res-t-words { flex: none; }
.res-t[data-look="tall"] .res-t-graph { flex: 1 1 44px; height: auto; min-height: 44px; }
.res-t[data-look="wide"] .res-t-main { align-items: stretch; gap: 16px; }
.res-t[data-look="small"] .res-t-words { flex: 0 1 auto; }
.res-t[data-look="small"] .res-t-main { justify-content: space-between; }
.res-t[data-look="wide"] .res-t-words { flex: 0 0 auto; align-self: center; }
.res-t[data-look="wide"] .res-t-graph { flex: 1 1 0; height: auto; min-height: 56px; }
.res-forces { border-radius: 16px; padding: 10px 14px 12px; flex: none; }
.res-forces-row { display: grid; gap: 10px 8px; margin-top: 6px; grid-template-columns: repeat(auto-fit, minmax(78px, 1fr)); }
.res-force { min-width: 0; position: relative; display: flex; flex-direction: column; align-items: flex-start; }
/* The number first, its name under it: the numbers stand in one line whatever the names do. */
.res-force .res-t-main { order: -1; flex: none; margin: 0 0 1px; min-height: 26px; }
.res-pin-off { display: none; }
.res-pin button:hover .res-pin-on { display: none; }
.res-pin button:hover .res-pin-off { display: block; }
@media (hover: hover) {
  .res-force .res-t-title { padding-right: 0 !important; }
  .res-pin:not([data-on]), .res-force-edit { opacity: 0; transition: opacity 150ms; }
  .res-t:hover .res-pin, .res-force:hover .res-pin, .res-force:hover .res-force-edit, .res-pin:focus-within, .res-force-edit:focus-within { opacity: 1; }
}
@media (max-width: 639px) { .res-t[data-look="small"] .res-t-main > [aria-hidden] { width: 56px !important; height: 56px !important; } .res-mosaic { grid-template-columns: minmax(0, 3fr) minmax(0, 3fr) repeat(3, minmax(0, 2fr)); } .res-t[data-look="tall"] .res-t-num, .res-t[data-look="wide"] .res-t-num { font-size: 34px !important; } }
.res-t-main { display: flex; flex: 1 1 auto; gap: 10px; align-items: center; margin-top: 6px; min-height: 0; }
.res-t-words { display: block; flex: 1 1 auto; min-width: 0; }
.res-t-graph { display: flex; flex-direction: column; flex: 0 1 44%; min-width: 44px; height: 32px; }
.res-pies { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); min-width: 0; }
.res-pie { min-height: 176px; min-width: 0; }
.res-pie-box { flex: 0 0 46%; align-self: stretch; min-height: 128px; container-type: size; display: grid; place-items: center; }
.res-strip-row::-webkit-scrollbar { display: none; }
@media (max-width: 639px) { .res-strip { flex-wrap: wrap; padding: 9px 10px 5px 16px !important; } .res-strip-row { order: 3; flex: 1 0 100% !important; } }
@media (min-width: 1100px) {
  .res-page { height: calc(100dvh - 80px); min-height: 520px; padding-bottom: 0; display: flex; flex-direction: column; }
  .res-body { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  .res-page:not(.res-fit) .res-body { display: block; overflow-y: auto; margin: 0 -6px; padding: 0 6px 6px; }
  .res-row { flex-direction: row; }
  .res-cabs { flex: 1 1 0; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .res-cabs[data-n="1"] { grid-template-columns: minmax(0, 1fr); }
  .res-cabs > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  .res-row[data-pies] .res-pies { display: flex; flex-direction: column; flex: 0 0 clamp(284px, 23vw, 380px); }
  .res-row[data-only] .res-pies { flex: 1 1 0; }
  .res-fit .res-row { flex: 1 1 0; min-height: 0; }
  .res-fit .res-cabs { grid-auto-rows: minmax(0, 1fr); min-height: 0; }
  .res-fit .res-card { min-height: 0; }
  .res-fit .res-scroll { flex: 1 1 0; overflow-y: auto; scrollbar-width: thin; }
  .res-fit .res-mosaic { flex: 1 0 auto; }
  .res-fit .res-mosaic:not(:has(.res-t-open)) { grid-auto-rows: minmax(auto, 1fr); }
  .res-fit .res-row[data-pies] .res-pies[data-many], .res-fit .res-row[data-pies] .res-pies:has(.res-pie-open) { overflow-y: auto; margin: -14px; padding: 14px; scrollbar-width: none; }
  .res-row[data-pies] .res-pie { flex: 1 0 calc((100% - 24px) / 3); min-height: 142px; }
  .res-row[data-pies] .res-pie-open { flex: 0 0 auto; }
  .res-row[data-pies] .res-pie-box { min-height: 90px; }
}
/* A short laptop: three pies and three rows of tiles still fit. */
@media (min-width: 1100px) and (max-height: 799px) {
  .res-card-head { padding: 5px 12px !important; }
  .res-card-head > span { width: 40px !important; height: 40px !important; }
  .res-row[data-pies] .gv-leg { gap: 4px !important; }
  .res-row[data-pies] .gv-leg b { font-size: 16px !important; }
  .res-row[data-pies] .gv-leg-amount { display: none; }
  .res-scroll { padding: 9px 10px; gap: 8px; }
  .res-mosaic { gap: 8px; }
  .res-t { padding: 8px 12px !important; }
  .res-t[data-look="wide"] .res-t-num { font-size: 34px !important; }
  .res-t[data-look="tall"] .res-t-num { font-size: 32px !important; }
  .res-t[data-look="wide"] .res-t-graph { min-height: 36px; }
  .res-forces { padding: 6px 12px 7px; }
  .res-forces-row { margin-top: 2px; }
  .res-force-last { display: none; }
  .res-t[data-look="wide"] .res-t-main, .res-t[data-look="tall"] .res-t-main { margin-top: 0; }
}
@media (min-width: 1600px) {
  .res-cabs[data-n="3"] { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .res-cabs[data-n="3"] > :last-child:nth-child(odd) { grid-column: auto; }
}
`;

/** The reason the database writes on a resource's first log row. */
const STARTING = 'Starting amount';

export default function ResourcesPage() {
  const { ref, role, staff, director, settings, core, cabinetId } = useCrisis();
  const [data, setData] = useState<{ types: ResourceType[]; resources: Resource[] } | null>(null);
  const [log, setLog] = useState<LogRow[]>([]);
  // The last change of every resource, read in the database (the 300-row log below can miss resources that changed long ago).
  const [lastChanges, setLastChanges] = useState<Map<string, LastChange>>(new Map());
  const [units, setUnits] = useState<MapUnitRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<null | 'edit' | 'templates' | 'pie'>(null);
  const [now, setNow] = useState(() => serverNow());
  // The small graph of every resource (the same page for staff, chairs and delegates; delegates read only what they can see).
  const series = useResourceSeries(ref, data?.resources ?? []);
  const canEdit = director || (role === 'backroomer' && settings.backroomPowers.resources);

  useEffect(() => { const t = window.setInterval(() => setNow(serverNow()), 30_000); return () => window.clearInterval(t); }, []);

  const read = useCallback(async () => {
    const d = await loadResources(ref);
    let rows: LogRow[] = [];
    const last = new Map<string, LastChange>();
    if (staff) {
      try {
        // The starting amount is where a resource began, not a change.
        for (const l of await loadResourceLastChanges(ref)) if (l.reason !== STARTING) last.set(l.resource_id, { delta: Number(l.delta), reason: l.reason });
      } catch { /* the tiles simply show no last change */ }
      const client = await getCrisisClient(ref.conf, ref.crisis);
      const res = await client.from('crisis_resource_log').select('id, resource_id, delta, amount_after, reason, member_id, created_at').eq('crisis_id', ref.id).order('created_at', { ascending: false }).limit(300);
      if (!res.error) rows = res.data as LogRow[];
    }
    return { d, rows, last };
  }, [ref, staff]);

  const apply = useCallback((r: { d: { types: ResourceType[]; resources: Resource[] }; rows: LogRow[]; last: Map<string, LastChange> }) => { setData(r.d); setLog(r.rows); setLastChanges(r.last); setError(null); }, []);

  useEffect(() => {
    let cancelled = false;
    read().then((r) => { if (!cancelled) apply(r); }).catch((e) => { if (!cancelled) setError(crisisError(e, 'Could not load the resources.')); });
    return () => { cancelled = true; };
  }, [read, apply]);
  // The resource log (staff) is written beside the amount, so its ping re-reads too; one re-read a second at most.
  const liveRead = useThrottledRead(() => {
    read().then(apply).catch((e) => notifyErr(crisisError(e, 'Could not refresh the resources.'), 'crisis-resources-refresh'));
  });
  useCrisisLive(ref.id, staff ? ['crisis_resources', 'crisis_resource_types', 'crisis_resource_log'] : ['crisis_resources', 'crisis_resource_types'], (changed) => {
    if (changed === null) { read().then(apply).catch((e) => notifyErr(crisisError(e, 'Could not refresh the resources.'), 'crisis-resources-refresh')); return; }
    liveRead();
  });

  // The units on the map, for the Forces of each cabinet. A dragged unit pings often, so this reads at most every four seconds.
  const readUnits = useCallback(() => { loadMapUnits(ref).then(setUnits).catch(() => { /* the forces keep what they had */ }); }, [ref]);
  useEffect(() => { readUnits(); }, [readUnits]);
  const unitsRead = useThrottledRead(readUnits, 4000);
  useCrisisLive(ref.id, ['crisis_units'], (changed) => { if (changed === null) readUnits(); else unitsRead(); });
  const onMap = useMemo(() => forcesOnMap(units), [units]);

  const refresh = useCallback(() => { read().then(apply).catch((e) => notifyErr(crisisError(e, 'Could not refresh the resources.'), 'crisis-resources-refresh')); }, [read, apply]);

  const byKey = useMemo(() => {
    const m = new Map<string, Resource>();
    for (const r of data?.resources ?? []) m.set(`${r.type_id}:${r.cabinet_id ?? ''}:${r.character_id ?? ''}`, r);
    return m;
  }, [data]);
  const lastByResource = lastChanges;
  // A first amount was saved: read again so the tile shows it at once.
  const onSet = (saved: boolean) => { if (saved) refresh(); };

  if (error && !data) return <Card style={{ marginTop: 8 }}><p role="alert" style={{ margin: 0, color: CK.red, fontWeight: 700 }}>{error}</p></Card>;
  if (!data) return <div className="flex flex-col" style={{ gap: 12, marginTop: 8 }}><Skeleton h={28} w={220} /><Skeleton h={130} r={22} /><Skeleton h={130} r={22} /></div>;

  // A shared total and the land are one pie for the whole crisis, beside the cabinets; everything else is a tile in its cabinet's card.
  const pieTypes = data.types.filter(isPie);
  const cabinetTypes = data.types.filter((t) => t.scope === 'cabinet' && !isPie(t) && t.kind !== 'units');
  const characterTypes = data.types.filter((t) => t.scope === 'character');

  // A delegate sees only the cabinets the database let through; staff see all.
  const mapOf = (id: string): Record<string, number> => (staff || id === cabinetId ? onMap.get(id) ?? {} : {});
  const hasMap = core.cabinets.some((cab) => Object.keys(mapOf(cab.id)).length > 0);
  const visibleCabinets = core.cabinets.filter((cab) => staff || Object.keys(mapOf(cab.id)).length > 0 || data.resources.some((r) => r.cabinet_id === cab.id && cabinetTypes.some((t) => t.id === r.type_id)) || core.characters.some((ch) => ch.cabinet_id === cab.id && data.resources.some((r) => r.character_id === ch.id)));
  const hasAnyType = cabinetTypes.length > 0 || characterTypes.length > 0 || hasMap;
  const many = visibleCabinets.length > 2;
  // Someone who can set amounts sees every resource in every cabinet, set or not; everyone else only what has an amount.
  const pins = data.types.filter((t) => t.pinned_at).length;
  const big = bigTypes(cabinetTypes);
  const realLog = log.filter((l) => l.reason !== STARTING);

  return (
    <div className={mode ? 'res-page' : 'res-page res-fit'} style={{ fontFamily: CK.font }}>
      <style>{PAGE_CSS}</style>
      <div className="flex items-center justify-between gap-3 flex-wrap" style={{ margin: '8px 0 12px', flex: 'none' }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: CK.ink }}>Resources</h1>
        {canEdit && !mode && (
          <div className="flex items-center gap-2 flex-wrap">
            <Btn tone="green" icon={<LayoutTemplate size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setMode('templates')}>Add a resource</Btn>
            {data.types.length > 0 && <Btn tone="ghost" icon={<Ruler size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setMode('edit')}>Names and measures</Btn>}
          </div>
        )}
      </div>

      {staff && !mode && data.types.length > 0 && <ChangeStrip rows={realLog} types={data.types} resources={data.resources} now={now} />}

      <div className="res-body">
      {mode === 'edit' && <EditResourceTypes refx={ref} types={data.types} resources={data.resources} onClose={() => setMode(null)} onChanged={refresh} />}
      {(mode === 'templates' || mode === 'pie') && (
        <ResourceTemplates
          refx={ref} types={data.types} resources={data.resources} cabinets={core.cabinets} characters={core.characters}
          startGroup={mode === 'pie' ? 'Shared total' : undefined}
          onClose={() => setMode(null)}
          onChanged={refresh}
        />
      )}

      {!data.types.length && !hasMap && !mode && (
        <Card warm>
          <div className="flex items-center flex-wrap" style={{ gap: 14 }}>
            <span aria-hidden style={{ width: 46, height: 46, borderRadius: '50%', display: 'grid', placeItems: 'center', color: CK.red, background: cabinetTint(CK.red, 0.1), flex: 'none' }}><LayoutTemplate size={22} strokeWidth={1.5} /></span>
            <div style={{ flex: '1 1 240px', minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 16, fontWeight: 800, color: CK.ink }}>{canEdit ? 'No resources yet' : 'Nothing here yet'}</b>
              <p style={{ margin: '2px 0 0', fontSize: 13.5, color: CK.inkSoft }}>{canEdit ? 'Add troops, money or standing, or make your own.' : 'No resources have been set up yet.'}</p>
            </div>
            {canEdit && <Btn tone="green" icon={<LayoutTemplate size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setMode('templates')}>Add a resource</Btn>}
          </div>
        </Card>
      )}

      {(hasAnyType || pieTypes.length > 0) && (
        <div className="res-row" data-pies={pieTypes.length > 0 && hasAnyType ? '' : undefined} data-only={pieTypes.length > 0 && !hasAnyType ? '' : undefined}>
          {pieTypes.length > 0 && (
            <div className="res-pies" data-many={pieTypes.length > 3 ? '' : undefined}>
              {pieTypes.map((t) => <PieCard key={t.id} refx={ref} type={t} resources={data.resources} cabinets={core.cabinets} canEdit={canEdit} onChanged={refresh} />)}
              {canEdit && !mode && pieTypes.length < 3 && <EmptyPie onAdd={() => setMode('pie')} />}
            </div>
          )}
          {hasAnyType && <div className="res-cabs" data-n={visibleCabinets.length}>
            {visibleCabinets.map((cab) => {
              const chars = core.characters.filter((c) => c.cabinet_id === cab.id && c.status !== 'spare');
              const mine = cabinetTypes.flatMap((t) => { const r = byKey.get(`${t.id}:${cab.id}:`) ?? null; return r || (canEdit && !isFromMap(t)) ? [{ t, r }] : []; });
              const has = (t: ResourceType) => mine.find((m) => m.t.id === t.id);
              const bigOnes = big.flatMap((t) => has(t) ?? []);
              const small = mine.filter((m) => !big.includes(m.t) && !forceOf(m.t));
              const forces = mine.filter((m) => !big.includes(m.t) && forceOf(m.t));
              const places = mosaic(bigOnes.length, small.length);
              // What the map has of a family stands beside the first resource of that family; a family with none stands alone.
              const map = mapOf(cab.id);
              const firstOf = new Map<string, string>();
              for (const m of [...bigOnes, ...forces]) { const f = forceOf(m.t); if (f && !firstOf.has(f.key)) firstOf.set(f.key, m.t.id); }
              const mapFor = (t: ResourceType) => { const f = forceOf(t); return f && firstOf.get(f.key) === t.id ? map[f.key] : undefined; };
              // The same kinds in every cabinet, so the two bands line up: a side without any reads 0.
              const mapOnly = FORCE_FAMILIES.filter((f) => !firstOf.has(f.key) && visibleCabinets.some((c) => mapOf(c.id)[f.key]));
              const tile = (m: { t: ResourceType; r: Resource | null }) => ({
                refx: ref, type: m.t, resource: m.r, target: { cabinet_id: cab.id }, last: m.r ? lastByResource.get(m.r.id) ?? null : null, canEdit,
                series: m.r ? series.get(m.r.id) ?? null : null, barColor: cab.color, onClose: onSet, onMap: mapFor(m.t), pins: canEdit ? pins : undefined,
              });
              const people = characterTypes.map((t) => ({
                t,
                rows: chars.flatMap((ch) => { const r = byKey.get(`${t.id}::${ch.id}`) ?? null; return r || canEdit ? [{ ch, r }] : []; }),
              })).filter((p) => p.rows.length > 0);

              return (
                <Card key={cab.id} className="res-card" style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderTop: `4px solid ${cab.color}` }}>
                  <div className="res-card-head flex items-center" style={{ gap: 10, padding: many ? '6px 12px' : '10px 12px 8px', background: cabinetTint(cab.color, 0.08), flex: 'none' }}>
                    <Avatar name={cab.short_name || cab.name} src={cab.logo_url} size={many ? 40 : 60} color={cab.color} />
                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere', flex: 1, minWidth: 0 }}>{cab.name}</h2>
                  </div>
                  <div className="res-scroll">
                    {mine.length === 0 && people.length === 0 && mapOnly.length === 0 && <p style={{ margin: 'auto', fontSize: 14, color: CK.inkSoft }}>Nothing set yet</p>}
                    {bigOnes.length + small.length > 0 && (
                      <div className="res-mosaic">
                        {bigOnes.map((m, i) => <ResourceTile key={m.t.id} {...tile(m)} place={places.big[i]} />)}
                        {small.map((m, i) => <ResourceTile key={m.t.id} {...tile(m)} place={places.small[i]} />)}
                      </div>
                    )}
                    {forces.length + mapOnly.length > 0 && (
                      <ForcesBand color={cab.color}>
                        {forces.map((m) => <ResourceTile key={m.t.id} {...tile(m)} place="force" />)}
                        {mapOnly.map((f) => <MapForce key={f.key} label={f.label} n={map[f.key] ?? 0} />)}
                      </ForcesBand>
                    )}
                    {people.map((p) => (
                      <Fragment key={p.t.id}>
                        <h3 style={{ margin: '4px 0 0', fontSize: 14, fontWeight: 800, color: CK.ink }}>{p.t.name} per character</h3>
                        <div className="res-tiles" style={{ flex: 'none' }}>
                          {p.rows.map(({ ch, r }) => (
                            <ResourceTile key={ch.id} refx={ref} type={p.t} resource={r} target={{ character_id: ch.id }} last={r ? lastByResource.get(r.id) ?? null : null} canEdit={canEdit}
                              series={r ? series.get(r.id) ?? null : null} onClose={onSet}
                              who={{ name: ch.name, picture_url: ch.picture_url, color: cab.color }} />
                          ))}
                        </div>
                      </Fragment>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>}

        </div>
      )}
      </div>
    </div>
  );
}
