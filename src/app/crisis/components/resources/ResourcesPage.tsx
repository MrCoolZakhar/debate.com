'use client';
// Gavelling Crisis: resources. Typed counters per cabinet and per character, a reason on every change.
// Staff and chairs see everything; delegates see what the database lets them (their cabinet and themselves).

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { CopyPlus, History, LayoutTemplate, Plus, Ruler } from 'lucide-react';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr } from '@/lib/appNotify';
import { crisisError, loadResourceLastChanges, loadResources } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { useCrisisLive, useThrottledRead } from '@/lib/crisis/live';
import type { Resource, ResourceType } from '@/lib/crisis/types';
import { Avatar, Btn, Card, CardTitle, CK, Skeleton, cabinetTint, waitLabel } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import AddResourceType from './AddResourceType';
import CopyCabinetResources from './CopyCabinetResources';
import EditResourceTypes from './EditResourceTypes';
import ResourceTemplates from './ResourceTemplates';
import ResourceTile, { signed, type LastChange } from './ResourceTile';
import { useResourceSeries } from './ResourceSpark';
import { serverNow } from '@/lib/serverClock';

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

  if (error && !data) return <Card style={{ marginTop: 8 }}><p role="alert" style={{ margin: 0, color: CK.red, fontWeight: 700 }}>{error}</p></Card>;
  if (!data) return <div className="flex flex-col" style={{ gap: 12, marginTop: 8 }}><Skeleton h={28} w={220} /><Skeleton h={130} r={22} /><Skeleton h={130} r={22} /></div>;

  const cabinetTypes = data.types.filter((t) => t.scope === 'cabinet');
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
  const visibleCabinets = core.cabinets.filter((cab) => staff || data.resources.some((r) => r.cabinet_id === cab.id) || core.characters.some((ch) => ch.cabinet_id === cab.id && data.resources.some((r) => r.character_id === ch.id)));
  const hasAnyType = cabinetTypes.length > 0 || characterTypes.length > 0;
  // One screen: the columns and the log scroll inside their own cards, never the page.
  const colMax = 'calc(100dvh - 170px)';
  const realLog = log.filter((l) => l.reason !== STARTING);

  return (
    <div style={{ paddingBottom: 24, fontFamily: CK.font }}>
      <div className="flex items-center justify-between gap-3 flex-wrap" style={{ margin: '8px 0 12px' }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: CK.ink }}>Resources</h1>
        {canEdit && !mode && (
          <div className="flex items-center gap-2 flex-wrap">
            <Btn tone="green" icon={<LayoutTemplate size={15} strokeWidth={1.5} aria-hidden />} onClick={() => { setTemplateCabinet(null); setMode('templates'); }}>Add a resource</Btn>
            {cabinetTypes.length > 0 && core.cabinets.length > 1 && <Btn tone="ghost" icon={<CopyPlus size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setMode('copy')}>Copy a cabinet</Btn>}
            {data.types.length > 0 && <Btn tone="ghost" icon={<Ruler size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setMode('edit')}>Names and measures</Btn>}
          </div>
        )}
      </div>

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

      {hasAnyType && (
        <div className="flex flex-wrap" style={{ gap: 12, alignItems: 'flex-start' }}>
          <div className="grid" style={{ flex: '1 1 520px', minWidth: 0, gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 430px), 1fr))', alignItems: 'start' }}>
            {visibleCabinets.map((cab) => {
              const chars = core.characters.filter((c) => c.cabinet_id === cab.id && c.status !== 'spare');
              return (
                <Card key={cab.id} style={{ padding: 0, maxHeight: colMax, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderTop: `4px solid ${cab.color}` }}>
                  <div className="flex items-center" style={{ gap: 10, padding: '10px 12px 8px', background: cabinetTint(cab.color, 0.08) }}>
                    <Avatar name={cab.short_name || cab.name} src={cab.logo_url} size={60} color={cab.color} />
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
                  <div style={{ display: 'grid', gap: 10, padding: 12, overflowY: 'auto', minHeight: 0, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 190px), 1fr))', alignContent: 'start' }}>
                    {cabinetTypes.map((t) => {
                      const r = byKey.get(`${t.id}:${cab.id}:`) ?? null;
                      if (!r && !canEdit) return null;
                      return <ResourceTile key={t.id} refx={ref} type={t} resource={r} target={{ cabinet_id: cab.id }} last={r ? lastByResource.get(r.id) ?? null : null} canEdit={canEdit} series={r ? series.get(r.id) ?? null : null} />;
                    })}
                    {characterTypes.map((t) => {
                      const tiles = chars.map((ch) => ({ ch, r: byKey.get(`${t.id}::${ch.id}`) ?? null })).filter((x) => x.r || canEdit);
                      if (!tiles.length) return null;
                      return (
                        <Fragment key={t.id}>
                          <p style={{ gridColumn: '1 / -1', margin: '4px 0 0', fontSize: 13, fontWeight: 800, color: CK.inkSoft }}>{t.name} per character</p>
                          {tiles.map(({ ch, r }) => (
                            <ResourceTile key={ch.id} refx={ref} type={t} resource={r} target={{ character_id: ch.id }} last={r ? lastByResource.get(r.id) ?? null : null} canEdit={canEdit}
                              series={r ? series.get(r.id) ?? null : null}
                              who={{ name: ch.name, picture_url: ch.picture_url, color: cab.color }} />
                          ))}
                        </Fragment>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>

          {staff && (
            <Card style={{ flex: '0 1 300px', minWidth: 260, maxHeight: colMax, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '12px 14px' }}>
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
  );
}
