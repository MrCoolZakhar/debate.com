'use client';
// Gavelling Crisis: resources. Typed counters per cabinet and per character, a reason on every change.
// Staff and chairs see everything; delegates see what the database lets them (their cabinet and themselves).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CopyPlus, History, LayoutTemplate, Plus, Ruler } from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { crisisError, loadResourceLastChanges, loadResources } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { useCrisisLive, useThrottledRead } from '@/lib/crisis/live';
import type { Resource, ResourceType } from '@/lib/crisis/types';
import { Btn, Card, CardTitle, CK, Skeleton, cabinetTint, waitLabel } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import AddResourceType from './AddResourceType';
import CopyCabinetResources from './CopyCabinetResources';
import EditResourceTypes from './EditResourceTypes';
import ResourceTemplates from './ResourceTemplates';
import ResourceTile, { signed, type LastChange } from './ResourceTile';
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

  return (
    <div style={{ paddingBottom: 40 }}>
      <div className="flex items-start justify-between gap-3 flex-wrap" style={{ margin: '8px 0 14px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: CK.ink }}>Resources</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13.5, color: CK.inkSoft }}>{staff ? 'Every change needs a reason, and the log keeps it.' : 'What your cabinet and you hold.'}</p>
        </div>
        {canEdit && !mode && (
          <div className="flex items-center gap-2 flex-wrap">
            <Btn tone="green" icon={<LayoutTemplate size={15} strokeWidth={1.5} aria-hidden />} onClick={() => { setTemplateCabinet(null); setMode('templates'); }}>Add from a template</Btn>
            {cabinetTypes.length > 0 && core.cabinets.length > 1 && <Btn tone="ghost" icon={<CopyPlus size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setMode('copy')}>Copy a cabinet</Btn>}
            <Btn tone="ghost" icon={<Plus size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setMode('add')}>Add a resource type</Btn>
            {data.types.length > 0 && <Btn tone="ghost" icon={<Ruler size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setMode('edit')}>Names and measures</Btn>}
          </div>
        )}
      </div>

      {staff && data.types.length > 0 && (
        <div className="flex items-center flex-wrap" style={{ gap: '6px 26px', margin: '0 0 16px' }}>
          <span className="inline-flex items-baseline gap-2"><b style={{ fontSize: 28, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.red }}>{data.types.length}</b><span style={{ fontSize: 13, fontWeight: 600, color: CK.inkSoft }}>{data.types.length === 1 ? 'resource type' : 'resource types'}</span></span>
          <span className="inline-flex items-baseline gap-2"><b style={{ fontSize: 28, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.red }}>{data.resources.length}</b><span style={{ fontSize: 13, fontWeight: 600, color: CK.inkSoft }}>{data.resources.length === 1 ? 'amount held' : 'amounts held'}</span></span>
          <span className="inline-flex items-baseline gap-2"><b style={{ fontSize: 28, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.red }}>{core.cabinets.length}</b><span style={{ fontSize: 13, fontWeight: 600, color: CK.inkSoft }}>{core.cabinets.length === 1 ? 'cabinet' : 'cabinets'}</span></span>
        </div>
      )}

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
              <p style={{ margin: '2px 0 0', fontSize: 13.5, color: CK.inkSoft }}>{canEdit ? 'Start from a template, such as Military or Economy, or add your own type.' : 'No resources have been set up yet.'}</p>
            </div>
            {canEdit && <Btn tone="green" icon={<LayoutTemplate size={15} strokeWidth={1.5} aria-hidden />} onClick={() => { setTemplateCabinet(null); setMode('templates'); }}>Add from a template</Btn>}
          </div>
        </Card>
      )}

      <div className="flex flex-col" style={{ gap: 18 }}>
        {visibleCabinets.map((cab) => {
          const chars = core.characters.filter((c) => c.cabinet_id === cab.id && c.status !== 'spare');
          const hasAny = cabinetTypes.length > 0 || characterTypes.length > 0;
          if (!hasAny) return null;
          const charIds = new Set(chars.map((ch) => ch.id));
          const held = data.resources.filter((r) => r.cabinet_id === cab.id || (r.character_id !== null && charIds.has(r.character_id))).length;
          return (
            <Card key={cab.id}>
              <div className="flex items-center gap-3 flex-wrap" style={{ marginBottom: 12, padding: '8px 10px', borderRadius: 16, background: cabinetTint(cab.color, 0.08) }}>
                {cab.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cab.logo_url} alt="" width={40} height={40} style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', background: '#FDFCF9', boxShadow: '0 2px 8px rgba(27,56,40,0.18)' }} />
                ) : <span aria-hidden style={{ width: 40, height: 40, borderRadius: '50%', background: cab.color, boxShadow: '0 2px 8px rgba(27,56,40,0.18)', flex: 'none' }} />}
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere', flex: '1 1 160px', minWidth: 0 }}>{cab.name}</h2>
                <span className="inline-flex items-baseline gap-1.5">
                  <b style={{ fontSize: 24, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: cab.color }}>{held}</b>
                  <span style={{ fontSize: 13, fontWeight: 600, color: CK.inkSoft }}>{held === 1 ? 'amount' : 'amounts'}</span>
                </span>
                {canEdit && !mode && (
                  <Btn tone="ghost" size="sm" icon={<LayoutTemplate size={13} strokeWidth={1.5} aria-hidden />} onClick={() => { setTemplateCabinet(cab.id); setMode('templates'); }}>Add from a template</Btn>
                )}
              </div>
              {cabinetTypes.length > 0 && (
                <div className="grid" style={{ gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
                  {cabinetTypes.map((t) => {
                    const r = byKey.get(`${t.id}:${cab.id}:`) ?? null;
                    if (!r && !canEdit) return null;
                    return <ResourceTile key={t.id} refx={ref} type={t} resource={r} target={{ cabinet_id: cab.id }} last={r ? lastByResource.get(r.id) ?? null : null} canEdit={canEdit} />;
                  })}
                </div>
              )}
              {characterTypes.map((t) => {
                const tiles = chars.map((ch) => ({ ch, r: byKey.get(`${t.id}::${ch.id}`) ?? null })).filter((x) => x.r || canEdit);
                if (!tiles.length) return null;
                return (
                  <div key={t.id} style={{ marginTop: 16 }}>
                    <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 800, color: CK.inkSoft }}>{t.name} per character</p>
                    <div className="grid" style={{ gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
                      {tiles.map(({ ch, r }) => (
                        <ResourceTile key={ch.id} refx={ref} type={t} resource={r} target={{ character_id: ch.id }} last={r ? lastByResource.get(r.id) ?? null : null} canEdit={canEdit}
                          who={{ name: ch.name, picture_url: ch.picture_url, color: cab.color }} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </Card>
          );
        })}
      </div>

      {staff && (
        <Card style={{ marginTop: 18 }}>
          <CardTitle icon={<History size={17} strokeWidth={1.5} aria-hidden />} right={<span><b style={{ fontSize: 22, fontVariantNumeric: 'tabular-nums' }}>{log.filter((l) => l.reason !== STARTING).length}</b> <span style={{ fontSize: 13, color: CK.inkSoft, fontWeight: 600 }}>changes</span></span>}>Change Log</CardTitle>
          {!log.length && <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>No changes yet.</p>}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {log.map((l) => {
              const who = core.members.find((m) => m.id === l.member_id)?.display_name ?? 'The system';
              return (
                <li key={l.id} className="flex items-baseline gap-3 flex-wrap" style={{ padding: '8px 0', borderTop: `1px solid ${CK.hair}` }}>
                  <span style={{ width: 70, fontSize: 12, color: CK.muted, fontWeight: 600 }}>{waitLabel(l.created_at, now)}</span>
                  <b style={{ fontSize: 14, fontVariantNumeric: 'tabular-nums', color: Number(l.delta) < 0 ? CK.danger : CK.ok, minWidth: 48 }}>{signed(Number(l.delta))}</b>
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: CK.ink, overflowWrap: 'anywhere' }}>{describe(resById.get(l.resource_id))}</span>
                  <span style={{ fontSize: 13, color: CK.inkSoft, overflowWrap: 'anywhere', flex: '1 1 200px' }}>{l.reason ?? 'No reason given'} · {who}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
