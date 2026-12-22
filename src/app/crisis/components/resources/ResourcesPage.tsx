'use client';
// Gavelling Crisis: resources. Typed counters per cabinet and per character, a reason on every change.
// Staff and chairs see everything; delegates see what the database lets them (their cabinet and themselves).

import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CopyPlus, History, LayoutTemplate, Plus, Ruler } from 'lucide-react';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr } from '@/lib/appNotify';
import { crisisError, loadResourceLastChanges, loadResources } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { useCrisisLive, useThrottledRead } from '@/lib/crisis/live';
import { isCount, isPie } from '@/lib/crisis/resourceKinds';
import type { Resource, ResourceType } from '@/lib/crisis/types';
import { Avatar, Btn, Card, CardTitle, CK, Skeleton, cabinetTint, resourceIcon, waitLabel } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import AddResourceType from './AddResourceType';
import CopyCabinetResources from './CopyCabinetResources';
import EditResourceTypes from './EditResourceTypes';
import ResourceTemplates from './ResourceTemplates';
import PieCard from './PieCard';
import ResourceTile, { signed, type LastChange } from './ResourceTile';
import { useResourceSeries } from './ResourceSpark';
import { serverNow } from '@/lib/serverClock';

// From 1100px the page is EXACTLY the screen under the top bar and never scrolls (the same height maths as Crisis Command). The
// cabinet cards share the height (two columns, three from 1600px for three cabinets, an odd last card takes the whole row); inside a
// card the tiles grow up to 250px, then the list scrolls inside the card. With a panel open (add, copy, names) the part under the
// title scrolls instead. Below 1100px everything stacks and the page scrolls.
const PAGE_CSS = `
.res-page { padding-bottom: 24px; }
.res-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; }
.res-cabs { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); align-items: start; flex: 1 1 520px; min-width: 0; }
.res-card { max-height: calc(100dvh - 170px); }
.res-tiles { display: grid; gap: 10px; padding: 12px; overflow-y: auto; min-height: 0; align-content: start; grid-auto-flow: dense; grid-template-columns: repeat(auto-fill, minmax(min(46%, 132px), 1fr)); }
.res-t { min-height: 78px; }
.res-t-line { grid-column: span 2; grid-row: span 2; }
.res-t-bar { grid-column: span 2; }
.res-pies { display: flex; flex-direction: column; gap: 12px; flex: 1 1 300px; min-width: 0; }
.res-log { flex: 0 1 300px; max-height: calc(100dvh - 170px); }
@media (min-width: 1100px) {
  .res-page { height: calc(100dvh - 80px); min-height: 520px; padding-bottom: 0; display: flex; flex-direction: column; }
  .res-body { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  .res-page:not(.res-fit) .res-body { display: block; overflow-y: auto; margin: 0 -6px; padding: 0 6px 6px; }
  .res-cabs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .res-cabs[data-n="1"] { grid-template-columns: minmax(0, 1fr); }
  .res-cabs > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  .res-fit .res-row { flex: 1 1 0; min-height: 0; flex-wrap: nowrap; align-items: stretch; }
  .res-fit .res-cabs { align-items: start; grid-auto-rows: minmax(0, 1fr); min-height: 0; }
  .res-fit .res-card { max-height: 100%; min-height: 0; }
  .res-fit .res-tiles { flex: 0 1 auto; }
  .res-t-line { min-height: 176px; }
  .res-pies { flex: 0 0 clamp(270px, 22vw, 340px); }
  .res-fit .res-pies { overflow-y: auto; margin: -4px; padding: 4px; scrollbar-width: thin; }
  .res-row[data-pies] .res-log { flex: 0 1 240px; min-width: 210px !important; }
  .res-fit .res-log { max-height: 100%; align-self: flex-start; }
}
@media (max-width: 1099px) {
  .res-log { flex: 1 1 300px; }
}
@media (min-width: 1600px) {
  .res-cabs[data-n="3"] { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .res-cabs[data-n="3"] > :last-child:nth-child(odd) { grid-column: auto; }
}
`;

/** The reason the database writes on a resource's first log row. */
const STARTING = 'Starting amount';

interface LogRow { id: string; resource_id: string; delta: number; amount_after: number; reason: string | null; member_id: string | null; created_at: string }

export default function ResourcesPage() {
  const { ref, role, staff, director, settings, core } = useCrisis();
  const [data, setData] = useState<{ types: ResourceType[]; resources: Resource[] } | null>(null);
  const [log, setLog] = useState<LogRow[]>([]);
  // The last change of every resource, read in the database (the 300-row log below can miss resources that changed long ago).
  const [lastChanges, setLastChanges] = useState<Map<string, LastChange>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<null | 'add' | 'edit' | 'templates' | 'copy'>(null);
  // A cabinet's own "Add from a template" button opens the templates already aimed at that cabinet.
  const [templateCabinet, setTemplateCabinet] = useState<string | null>(null);
  // The not-yet-set resource whose amount is being typed (`type:cabinet:character`).
  const [setting, setSetting] = useState<string | null>(null);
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

  const refresh = useCallback(() => { read().then(apply).catch((e) => notifyErr(crisisError(e, 'Could not refresh the resources.'), 'crisis-resources-refresh')); }, [read, apply]);

  const byKey = useMemo(() => {
    const m = new Map<string, Resource>();
    for (const r of data?.resources ?? []) m.set(`${r.type_id}:${r.cabinet_id ?? ''}:${r.character_id ?? ''}`, r);
    return m;
  }, [data]);
  const lastByResource = lastChanges;
  // Saved: read again so the new tile appears at once.
  const closeSetting = (saved: boolean) => { setSetting(null); if (saved) refresh(); };

  if (error && !data) return <Card style={{ marginTop: 8 }}><p role="alert" style={{ margin: 0, color: CK.red, fontWeight: 700 }}>{error}</p></Card>;
  if (!data) return <div className="flex flex-col" style={{ gap: 12, marginTop: 8 }}><Skeleton h={28} w={220} /><Skeleton h={130} r={22} /><Skeleton h={130} r={22} /></div>;

  // A shared total and the land are one pie for the whole crisis, beside the cabinets; everything else is a tile in its cabinet's card.
  const pieTypes = data.types.filter(isPie);
  const cabinetTypes = data.types.filter((t) => t.scope === 'cabinet' && !isPie(t));
  const characterTypes = data.types.filter((t) => t.scope === 'character');
  const resById = new Map(data.resources.map((r) => [r.id, r]));
  const typeById = new Map(data.types.map((t) => [t.id, t]));

  const describe = (r: Resource | undefined): string => {
    if (!r) return 'Removed resource';
    const t = typeById.get(r.type_id)?.name ?? 'Resource';
    const who = r.character_id ? core.characters.find((c) => c.id === r.character_id)?.name : core.cabinets.find((c) => c.id === r.cabinet_id)?.name;
    return who ? `${t}, ${who}` : t;
  };

  // A delegate sees only the cabinets the database let through; staff see all.
  const visibleCabinets = core.cabinets.filter((cab) => staff || data.resources.some((r) => r.cabinet_id === cab.id && cabinetTypes.some((t) => t.id === r.type_id)) || core.characters.some((ch) => ch.cabinet_id === cab.id && data.resources.some((r) => r.character_id === ch.id)));
  const hasAnyType = cabinetTypes.length > 0 || characterTypes.length > 0;
  const many = visibleCabinets.length > 2;
  const realLog = log.filter((l) => l.reason !== STARTING);

  return (
    <div className={mode ? 'res-page' : 'res-page res-fit'} style={{ fontFamily: CK.font }}>
      <style>{PAGE_CSS}</style>
      <div className="flex items-center justify-between gap-3 flex-wrap" style={{ margin: '8px 0 12px', flex: 'none' }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: CK.ink }}>Resources</h1>
        {canEdit && !mode && (
          <div className="flex items-center gap-2 flex-wrap">
            <Btn tone="green" icon={<LayoutTemplate size={15} strokeWidth={1.5} aria-hidden />} onClick={() => { setTemplateCabinet(null); setMode('templates'); }}>Add a resource</Btn>
            {cabinetTypes.some(isCount) && core.cabinets.length > 1 && <Btn tone="ghost" icon={<CopyPlus size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setMode('copy')}>Copy a cabinet</Btn>}
            {data.types.length > 0 && <Btn tone="ghost" icon={<Ruler size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setMode('edit')}>Names and measures</Btn>}
          </div>
        )}
      </div>

      <div className="res-body">
      {mode === 'add' && <AddResourceType refx={ref} onClose={() => { setMode(null); refresh(); }} />}
      {mode === 'edit' && <EditResourceTypes refx={ref} types={data.types} resources={data.resources} onClose={() => setMode(null)} onChanged={refresh} />}
      {mode === 'templates' && (
        <ResourceTemplates
          refx={ref} types={data.types} resources={data.resources} cabinets={core.cabinets} characters={core.characters}
          presetCabinet={templateCabinet}
          onCustom={() => setMode('add')}
          onClose={() => setMode(null)}
          onChanged={refresh}
        />
      )}
      {mode === 'copy' && <CopyCabinetResources refx={ref} types={data.types} resources={data.resources} cabinets={core.cabinets} onClose={() => setMode(null)} onChanged={refresh} />}

      {!data.types.length && mode !== 'templates' && mode !== 'add' && (
        <Card warm>
          <div className="flex items-center flex-wrap" style={{ gap: 14 }}>
            <span aria-hidden style={{ width: 46, height: 46, borderRadius: '50%', display: 'grid', placeItems: 'center', color: CK.red, background: cabinetTint(CK.red, 0.1), flex: 'none' }}><LayoutTemplate size={22} strokeWidth={1.5} /></span>
            <div style={{ flex: '1 1 240px', minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 16, fontWeight: 800, color: CK.ink }}>{canEdit ? 'No resources yet' : 'Nothing here yet'}</b>
              <p style={{ margin: '2px 0 0', fontSize: 13.5, color: CK.inkSoft }}>{canEdit ? 'Add troops, money or standing, or make your own.' : 'No resources have been set up yet.'}</p>
            </div>
            {canEdit && <Btn tone="green" icon={<LayoutTemplate size={15} strokeWidth={1.5} aria-hidden />} onClick={() => { setTemplateCabinet(null); setMode('templates'); }}>Add a resource</Btn>}
          </div>
        </Card>
      )}

      {(hasAnyType || pieTypes.length > 0) && (
        <div className="res-row" data-pies={pieTypes.length > 0 && hasAnyType ? '' : undefined}>
          {pieTypes.length > 0 && (
            <div className="res-pies">
              {pieTypes.map((t) => <PieCard key={t.id} refx={ref} type={t} resources={data.resources} cabinets={core.cabinets} canEdit={canEdit} size={pieTypes.length === 1 ? 230 : pieTypes.length === 2 ? 170 : 128} onChanged={refresh} />)}
            </div>
          )}
          {hasAnyType && <div className="res-cabs" data-n={visibleCabinets.length}>
            {visibleCabinets.map((cab) => {
              const chars = core.characters.filter((c) => c.cabinet_id === cab.id && c.status !== 'spare');
              // What has an amount is a tile; what has none yet is one small press in the row at the bottom (only for who may set it).
              const setTiles = cabinetTypes.flatMap((t) => { const r = byKey.get(`${t.id}:${cab.id}:`); return r ? [{ t, r }] : []; });
              const people = characterTypes.map((t) => ({
                t,
                set: chars.flatMap((ch) => { const r = byKey.get(`${t.id}::${ch.id}`); return r ? [{ ch, r }] : []; }),
                unset: canEdit ? chars.filter((ch) => !byKey.has(`${t.id}::${ch.id}`)) : [],
              }));
              const unset = canEdit ? cabinetTypes.filter((t) => isCount(t) && !byKey.has(`${t.id}:${cab.id}:`)) : [];
              const nothingSet = !setTiles.length && people.every((p) => !p.set.length);
              const hasUnset = unset.length > 0 || people.some((p) => p.unset.length > 0);
              const hasPeople = people.some((p) => p.set.length > 0);

              // The editor of the unset resource being set, in place, above the row.
              let editor: ReactNode = null;
              for (const t of unset) {
                const key = `${t.id}:${cab.id}:`;
                if (key === setting) editor = <ResourceTile key={key} refx={ref} type={t} resource={null} target={{ cabinet_id: cab.id }} last={null} canEdit startOpen onClose={closeSetting} />;
              }
              for (const p of people) for (const ch of p.unset) {
                const key = `${p.t.id}::${ch.id}`;
                if (key === setting) editor = <ResourceTile key={key} refx={ref} type={p.t} resource={null} target={{ character_id: ch.id }} last={null} canEdit startOpen onClose={closeSetting} who={{ name: ch.name, picture_url: ch.picture_url, color: cab.color }} />;
              }

              const unsetRow = hasUnset ? (
                <>
                  {editor && <div style={{ textAlign: 'left' }}>{editor}</div>}
                  <div className="flex flex-wrap items-center" style={{ gap: 6, justifyContent: nothingSet ? 'center' : 'flex-start' }} role="group" aria-label={`Not set yet for ${cab.name}`}>
                    {unset.filter((t) => `${t.id}:${cab.id}:` !== setting).map((t) => (
                      <UnsetChip key={t.id} label={`Set ${t.name} for ${cab.name}`} icon={<span style={{ color: CK.red, lineHeight: 0 }}>{resourceIcon(t.name, 15)}</span>} onClick={() => setSetting(`${t.id}:${cab.id}:`)}>{t.name}</UnsetChip>
                    ))}
                    {people.filter((p) => p.unset.length > 0).map((p) => (
                      <Fragment key={p.t.id}>
                        <span className="inline-flex items-center" style={{ gap: 5, fontSize: 12.5, fontWeight: 800, color: CK.inkSoft }}>
                          <span style={{ color: CK.red, lineHeight: 0 }}>{resourceIcon(p.t.name, 14)}</span>{p.t.name} per character
                        </span>
                        {p.unset.filter((ch) => `${p.t.id}::${ch.id}` !== setting).map((ch) => (
                          <UnsetChip key={ch.id} label={`Set ${p.t.name} for ${ch.name}`} icon={<Avatar name={ch.name} src={ch.picture_url} size={20} color={cab.color} />} onClick={() => setSetting(`${p.t.id}::${ch.id}`)}>{ch.name}</UnsetChip>
                        ))}
                      </Fragment>
                    ))}
                  </div>
                </>
              ) : null;

              return (
                <Card key={cab.id} className="res-card" style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderTop: `4px solid ${cab.color}` }}>
                  <div className="flex items-center" style={{ gap: 10, padding: many ? '6px 12px' : '10px 12px 8px', background: cabinetTint(cab.color, 0.08), flex: 'none' }}>
                    <Avatar name={cab.short_name || cab.name} src={cab.logo_url} size={many ? 40 : 60} color={cab.color} />
                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere', flex: 1, minWidth: 0 }}>{cab.name}</h2>
                    {canEdit && !mode && (
                      <HoverHint text="Add a resource to this cabinet">
                        <button
                          type="button"
                          aria-label={`Add a resource to ${cab.name}`}
                          onClick={() => { setTemplateCabinet(cab.id); setMode('templates'); }}
                          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.95] transition-transform"
                          style={{ border: 0, cursor: 'pointer', width: 32, height: 32, borderRadius: 10, display: 'grid', placeItems: 'center', background: CK.card, color: CK.forest, boxShadow: CK.shadowSm }}
                        >
                          <Plus size={16} strokeWidth={1.5} aria-hidden />
                        </button>
                      </HoverHint>
                    )}
                  </div>
                  {nothingSet ? (
                    <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', display: 'flex', padding: 14 }}>
                      {/* margin auto centres it, and never cuts the top off when it has to scroll. */}
                      <div className="flex flex-col" style={{ gap: 10, margin: 'auto', width: '100%', textAlign: 'center' }}>
                        <span aria-hidden style={{ color: CK.red, lineHeight: 0, alignSelf: 'center' }}><LayoutTemplate size={34} strokeWidth={1.5} /></span>
                        <b style={{ fontSize: 16, fontWeight: 800, color: CK.ink }}>{hasUnset ? 'Set the first amount' : 'Nothing set yet'}</b>
                        {unsetRow}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="res-tiles" data-people={hasPeople ? '' : undefined}>
                        {setTiles.map(({ t, r }) => (
                          <ResourceTile key={t.id} refx={ref} type={t} resource={r} target={{ cabinet_id: cab.id }} last={lastByResource.get(r.id) ?? null} canEdit={canEdit} series={series.get(r.id) ?? null} barColor={cab.color} />
                        ))}
                        {people.filter((p) => p.set.length > 0).map((p) => (
                          <Fragment key={p.t.id}>
                            <p style={{ gridColumn: '1 / -1', margin: '4px 0 0', fontSize: 13, fontWeight: 800, color: CK.inkSoft }}>{p.t.name} per character</p>
                            {p.set.map(({ ch, r }) => (
                              <ResourceTile key={ch.id} refx={ref} type={p.t} resource={r} target={{ character_id: ch.id }} last={lastByResource.get(r.id) ?? null} canEdit={canEdit}
                                series={series.get(r.id) ?? null}
                                who={{ name: ch.name, picture_url: ch.picture_url, color: cab.color }} />
                            ))}
                          </Fragment>
                        ))}
                      </div>
                      {unsetRow && (
                        <div className="flex flex-col" style={{ gap: 8, flex: '0 0 auto', maxHeight: '60%', overflowY: 'auto', padding: '9px 12px 11px', borderTop: `1px solid ${CK.hair}`, marginTop: 'auto' }}>
                          {unsetRow}
                        </div>
                      )}
                    </>
                  )}
                </Card>
              );
            })}
          </div>}

          {staff && (
            <Card className="res-log" style={{ minWidth: 260, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '12px 14px' }}>
              <CardTitle icon={<History size={17} strokeWidth={1.5} aria-hidden />} right={<b style={{ fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>{realLog.length}</b>}>Change Log</CardTitle>
              {!realLog.length && <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>No changes yet.</p>}
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, overflowY: 'auto', minHeight: 0 }}>
                {realLog.map((l) => {
                  const who = core.members.find((m) => m.id === l.member_id)?.display_name ?? 'The system';
                  return (
                    <li key={l.id} style={{ padding: '7px 0', borderTop: `1px solid ${CK.hair}` }}>
                      <p className="flex items-baseline" style={{ margin: 0, gap: 8 }}>
                        <b style={{ fontSize: 14, fontVariantNumeric: 'tabular-nums', color: Number(l.delta) < 0 ? CK.danger : CK.ok }}>{signed(Number(l.delta))}</b>
                        <span style={{ fontSize: 13, fontWeight: 700, color: CK.ink, overflowWrap: 'anywhere', flex: 1, minWidth: 0 }}>{describe(resById.get(l.resource_id))}</span>
                        <span style={{ fontSize: 11.5, color: CK.muted, fontWeight: 600, whiteSpace: 'nowrap' }}>{waitLabel(l.created_at, now)}</span>
                      </p>
                      <p style={{ margin: '1px 0 0', fontSize: 12.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{l.reason ?? 'No reason given'} · {who}</p>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      )}
      </div>
    </div>
  );
}

/** One resource with no amount yet: its icon, its name and a plus. A press opens the editor in place. */
function UnsetChip({ label, icon, children, onClick }: { label: string; icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] hover:-translate-y-px active:scale-[0.97] transition-transform"
      style={{ gap: 6, border: 0, cursor: 'pointer', borderRadius: 10, padding: '5px 8px 5px 9px', fontSize: 12.5, fontWeight: 700, fontFamily: CK.font, background: CK.card, color: CK.ink, boxShadow: `${CK.shadowSm}, inset 0 0 0 1px ${CK.hair}`, textAlign: 'left' }}
    >
      {icon}
      <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{children}</span>
      <Plus size={14} strokeWidth={1.5} aria-hidden style={{ color: CK.red, flex: 'none' }} />
    </button>
  );
}
