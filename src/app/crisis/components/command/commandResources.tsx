'use client';
// Gavelling Crisis: Cabinet Resources on Crisis Command, as a small overview strip under the map.
// Up to four cabinets stand side by side with every resource named once (Peter, 22 Dec 2026: they all hold the same ones). More than
// four, or a single one: a line per cabinet with each resource as a small chip. A click opens the resource's history graph in
// a pop-up; "See all" opens every resource of every cabinet.

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Landmark } from 'lucide-react';
import { amount as fmtAmount } from '@/lib/crisis/format';
import type { Cabinet, Resource, ResourceType } from '@/lib/crisis/types';
import { Btn, Card, CardTitle, cabinetTint, CK, resourceIcon, Skeleton } from '../../crisisKit';
import { CabinetLogo } from '../directives/directiveParts';
import ResourceHistoryDialog from '../resources/ResourceHistoryDialog';
import CabinetResourcesDialog from './CabinetResourcesDialog';
import { groupResourcesByCabinet } from './commandData';
import { EmptyLine, LinkBtn } from './commandParts';
import { HoverHint } from '@/components/HoverHint';
import { bigAmount, pctText, shareOf } from '@/lib/crisis/resourceKinds';
import { MiniPie } from '../resources/SharePie';

/** Chips shown per cabinet on Command; "See all" opens everything. */
const PER_CABINET = 8;
const PER_CABINET_TWO = 10;
/** Three or more cabinets in two columns: fewer chips each, so the card stays short and the rooms above keep their height. */
const PER_CABINET_MANY = 4;

function Chip({ name, unit, value, change, color, share, onOpen }: {
  name: string; unit?: string | null; value: number; change?: number; color: string; onOpen: () => void;
  /** The cabinet's slice of a pie, 0 to 100: drawn as a small pie, read as a percent. */
  share?: number | null;
}) {
  const up = (change ?? 0) > 0;
  const shown = share !== null && share !== undefined ? pctText(share) : bigAmount(value);
  return (
    <HoverHint text={`${name}${unit ? ` (${unit})` : ''}: see how it changed`}><button
      type="button"
      onClick={onOpen}
      aria-label={`${name}, ${fmtAmount(value)}${unit ? ` ${unit}` : ''}${change ? `, last change ${up ? 'up' : 'down'} ${fmtAmount(Math.abs(change))}` : ''}. See how it changed`}
      className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] transition-transform hover:-translate-y-px active:scale-[0.97]"
      style={{ border: 0, cursor: 'pointer', background: CK.card, boxShadow: CK.shadowSm, borderRadius: 999, padding: '1px 8px 1px 1px', gap: 5, fontFamily: CK.font, color: CK.ink }}
    >
      {share !== null && share !== undefined ? <MiniPie pct={share} color={color} size={26} /> : (
        <span aria-hidden style={{ width: 26, height: 26, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center', color, background: cabinetTint(color, 0.16) }}>
          {resourceIcon(name, 15)}
        </span>
      )}
      <b style={{ fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{shown}</b>
      {change ? (
        <span className="inline-flex items-center" style={{ gap: 1, fontSize: 11, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: up ? CK.ok : CK.danger }}>
          {up ? <ArrowUp size={10} strokeWidth={2} aria-hidden /> : <ArrowDown size={10} strokeWidth={2} aria-hidden />}
          {bigAmount(Math.abs(change))}
        </span>
      ) : null}
    </button></HoverHint>
  );
}

/** Every cabinet holds the same resources, so they stand side by side: one named row each, one tinted column per cabinet. */
function CompareTable({ cabinets, types, resources, changes, onOpen }: { cabinets: Cabinet[]; types: ResourceType[]; resources: Resource[]; changes: Map<string, number>; onOpen: (id: string) => void }) {
  const rows = types.filter((t) => t.scope === 'cabinet' && resources.some((r) => r.type_id === t.id && r.cabinet_id));
  const roomy = cabinets.length <= 2;
  const cell = { padding: roomy ? '0 10px' : '0 5px', height: 27 } as const;
  return (
    <div style={{ flex: '0 1 auto', minHeight: 0, overflowY: 'auto', scrollbarWidth: 'thin' }}>
      <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '5px 0', margin: '0 -5px', fontFamily: CK.font, color: CK.ink }}>
        <thead><tr>
          <th style={{ width: roomy ? '36%' : '32%' }}><span className="sr-only">Resource</span></th>
          {cabinets.map((c) => (
            <th key={c.id} scope="col" style={{ ...cell, height: 32, textAlign: 'left', background: `color-mix(in srgb, ${c.color} 8%, ${CK.card})`, borderRadius: '12px 12px 0 0', position: 'sticky', top: 0 }}>
              <span className="flex items-center" style={{ gap: 6 }}><CabinetLogo cabinet={c} size={22} /><b style={{ fontSize: 12.5, fontWeight: 800, color: c.color, overflowWrap: 'anywhere', lineHeight: 1.1 }}>{c.short_name || c.name}</b></span>
            </th>
          ))}
        </tr></thead>
        <tbody>
          {rows.map((t, i) => (
            <tr key={t.id}>
              <th scope="row" style={{ textAlign: 'left', padding: '2px 4px 2px 5px' }}>
                <span className="flex items-center" style={{ gap: 7, fontSize: 12.5, fontWeight: 700, lineHeight: 1.15 }}><span aria-hidden style={{ color: CK.red, lineHeight: 0, flex: 'none' }}>{resourceIcon(t.name, 15)}</span><span style={{ overflowWrap: 'anywhere' }}>{t.name}</span></span>
              </th>
              {cabinets.map((c) => {
                const r = resources.find((x) => x.type_id === t.id && x.cabinet_id === c.id);
                const share = r ? shareOf(t, r, resources) : null;
                const change = r ? changes.get(r.id) ?? 0 : 0;
                return (
                  <td key={c.id} style={{ ...cell, background: `color-mix(in srgb, ${c.color} 8%, ${CK.card})`, borderRadius: i === rows.length - 1 ? '0 0 12px 12px' : undefined }}>
                    {!r ? <span style={{ fontSize: 12.5, color: CK.inkSoft }}>Not set</span> : (
                      <button type="button" onClick={() => onOpen(r.id)} aria-label={`${t.name}, ${c.name}, ${share !== null ? pctText(share) : fmtAmount(r.amount)}. See how it changed`}
                        className="flex items-center w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] transition-transform hover:translate-x-0.5"
                        style={{ gap: 6, border: 0, background: 'transparent', padding: 0, height: 27, cursor: 'pointer', fontFamily: CK.font, color: CK.ink, borderRadius: 8 }}>
                        {share !== null && <MiniPie pct={share} color={c.color} size={17} />}
                        <b style={{ fontSize: 14.5, fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{share !== null ? pctText(share) : `${bigAmount(r.amount)}${t.unit === '%' ? '%' : ''}`}</b>
                        {roomy && change !== 0 && share === null && (
                          <span className="inline-flex items-center" style={{ fontSize: 11.5, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: change > 0 ? CK.ok : CK.danger }}>
                            {change > 0 ? <ArrowUp size={11} strokeWidth={2} aria-hidden /> : <ArrowDown size={11} strokeWidth={2} aria-hidden />}{bigAmount(Math.abs(change))}
                          </span>
                        )}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ResourcesStrip({ cabinets, types, resources, changes, loaded, resourcesHref, columns = 1 }: {
  cabinets: Cabinet[]; types: ResourceType[]; resources: Resource[]; changes: Map<string, number>; loaded: boolean;
  /** The Resources page, where cabinet resources are added: offered when there are none yet. */
  resourcesHref?: string;
  /** 2: the cabinets sit in two columns (Command's right column, review round 1); each band stacks its name over its chips. */
  columns?: 1 | 2;
}) {
  const [view, setView] = useState<{ kind: 'all' } | { kind: 'one'; id: string } | null>(null);
  const typeById = useMemo(() => new Map(types.map((t) => [t.id, t])), [types]);
  const byCab = useMemo(() => groupResourcesByCabinet(resources), [resources]);
  const cabinetRows = (cabId: string) => (byCab.get(cabId) ?? []).filter((r) => typeById.get(r.type_id)?.scope === 'cabinet')
    .sort((a, b) => (typeById.get(a.type_id)?.sort ?? 0) - (typeById.get(b.type_id)?.sort ?? 0));
  const two = columns === 2;
  const withRes = cabinets.filter((c) => cabinetRows(c.id).length > 0);
  const one = view?.kind === 'one' ? resources.find((r) => r.id === view.id) ?? null : null;
  const oneType = one ? typeById.get(one.type_id) : undefined;
  const oneCab = one ? cabinets.find((c) => c.id === one.cabinet_id) : undefined;

  return (
    <Card className="cmd-card cmd-res" style={{ padding: '10px 12px 10px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ marginBottom: -4, flex: 'none' }}>
        <CardTitle
          icon={<Landmark size={16} strokeWidth={1.5} />}
          right={withRes.length > 0 ? <Btn size="sm" tone="ghost" onClick={() => setView({ kind: 'all' })}>See all</Btn> : undefined}
        >
          Cabinet Resources
        </CardTitle>
      </div>
      {!loaded ? <Skeleton h={34} r={12} />
        : withRes.length === 0 ? (
          <div className="flex items-center justify-between flex-wrap" style={{ gap: '4px 10px' }}>
            <EmptyLine>No cabinet resources yet.</EmptyLine>
            {resourcesHref && <LinkBtn href={resourcesHref}>Add resources</LinkBtn>}
          </div>
        )
        : withRes.length <= 4 && cabinets.length > 1 ? (
          <CompareTable cabinets={withRes} types={types} resources={resources} changes={changes} onOpen={(id) => setView({ kind: 'one', id })} />
        )
        : (
          <div className={two ? 'grid' : 'flex flex-col'} style={{ gap: 5, flex: '0 1 auto', minHeight: 0, overflowY: 'auto', ...(two ? { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', alignContent: 'start' } : {}) }}>
            {withRes.map((cab, i) => {
              const rows = cabinetRows(cab.id);
              const shown = rows.slice(0, two ? (withRes.length > 2 ? PER_CABINET_MANY : PER_CABINET_TWO) : PER_CABINET);
              // An odd last band in two columns takes the whole row.
              const wide = two && withRes.length % 2 === 1 && i === withRes.length - 1;
              return (
                // One tinted band per cabinet: the logo and name, then the chips packed close in rows. The card is as tall as its
                // bands, so nothing is left empty.
                <div key={cab.id} className={two ? 'flex flex-col' : 'flex items-center'} style={{ gap: two ? 6 : 10, minWidth: 0, padding: '5px 8px', borderRadius: 14, background: cabinetTint(cab.color, 0.07), gridColumn: wide ? '1 / -1' : undefined }}>
                  <span className="flex items-center" style={{ gap: 6, flex: 'none', ...(two ? {} : { width: 96 }), minWidth: 0 }}>
                    <CabinetLogo cabinet={cab} size={22} />
                    <b style={{ fontSize: 12.5, color: cab.color, overflowWrap: 'anywhere', lineHeight: 1.2 }}>{cab.short_name || cab.name}</b>
                  </span>
                  <span className="flex flex-wrap items-center" style={{ gap: '4px 5px', flex: 1, minWidth: 0 }}>
                    {shown.map((r) => {
                      const t = typeById.get(r.type_id);
                      return <Chip key={r.id} name={t?.name ?? 'Resource'} unit={t?.unit} value={r.amount} change={changes.get(r.id)} color={cab.color} share={shareOf(t, r, resources)} onOpen={() => setView({ kind: 'one', id: r.id })} />;
                    })}
                    {rows.length > shown.length && (
                      <button type="button" onClick={() => setView({ kind: 'all' })} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: CK.font, fontSize: 12, fontWeight: 700, color: CK.forest, textDecoration: 'underline', whiteSpace: 'nowrap' }}>
                        +{rows.length - shown.length} more
                      </button>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        )}

      {view?.kind === 'all' && (
        <CabinetResourcesDialog cabinets={cabinets} types={types} resources={resources} changes={changes} onClose={() => setView(null)} />
      )}
      {one && oneType && (
        <ResourceHistoryDialog
          resource={{ id: one.id, amount: one.amount }}
          typeName={oneType.name}
          unit={oneType.unit}
          color={oneCab?.color}
          onClose={() => setView(null)}
        />
      )}
    </Card>
  );
}
