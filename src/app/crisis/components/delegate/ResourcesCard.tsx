'use client';
// Gavelling Crisis: the delegate's resources. Not all one size (Peter, 22 Dec 2026): what the whole crisis shares is a pie across the card
// with every side's slice (two pies stand side by side, their words beneath, so both show without scrolling: 28 Dec 2026), a percentage is a wide bar, and a plain number is a small tile, two per row, in a soft tint of the cabinet colour.

import { useState } from 'react';
import { amount } from '@/lib/crisis/format';
import { isFromMap, isPie, type Pie } from '@/lib/crisis/resourceKinds';
import type { Resource, ResourceType } from '@/lib/crisis/types';
import { cabinetTint, CK, resourceIcon, Skeleton } from '../../crisisKit';
import ParamDeepLink, { flashResourcesBlock } from '../notifications/ParamDeepLink';
import { FromMap } from '../resources/PieCard';
import ResourceHistoryDialog from '../resources/ResourceHistoryDialog';
import { PieLegend, SharePie } from '../resources/SharePie';
import { HoverHint } from '@/components/HoverHint';

export default function ResourcesCard({ types, resources, pies, characterId, color }: {
  types: ResourceType[] | null; resources: Resource[]; pies: Pie[]; characterId: string | null; color: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const typeById = new Map((types ?? []).map((t) => [t.id, t]));
  const mine = resources.filter((r) => !isPie(typeById.get(r.type_id)));
  const slice = pies.flatMap((p) => p.slices.map((s) => ({ p, s }))).find((x) => openId && x.s.resource?.id === openId);
  return (
    <section id="resources" aria-labelledby="my-resources-title">
      <ParamDeepLink name="resources" onValue={flashResourcesBlock} />
      <h2 id="my-resources-title" style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 800, color: CK.ink }}>Resources</h2>
      {types === null ? (
        <div className="grid grid-cols-2 gap-2"><Skeleton h={72} r={12} /><Skeleton h={72} r={12} /></div>
      ) : mine.length === 0 && pies.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>No resources yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2.5" style={{ margin: 0, padding: 0, listStyle: 'none', gridAutoFlow: 'dense' }}>
          {pies.map((p, i) => {
            // Side by side in twos; a pie left over takes the whole width with its words beside it.
            const half = pies.length > 1 && !(i === pies.length - 1 && pies.length % 2 === 1);
            return (
            <li key={p.type.id} style={{ gridColumn: half ? undefined : '1 / -1', minWidth: 0, paddingBottom: 4 }}>
              <span className="flex items-center" style={{ gap: 6, marginBottom: 7 }}>
                <span style={{ color: CK.redDeep, lineHeight: 0 }}>{resourceIcon(p.type.name, 17)}</span>
                <b style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{p.type.name}</b>
                {p.type.kind === 'land' && !half && <FromMap />}
              </span>
              {half ? (
                <span style={{ display: 'grid', gap: 9 }}>
                  <span style={{ display: 'grid', placeItems: 'center' }}><SharePie pie={p} size={100} /></span>
                  <PieLegend pie={p} small line onOpen={setOpenId} />
                  {p.type.kind === 'land' && <FromMap />}
                </span>
              ) : (
                <span className="flex items-center" style={{ gap: 14 }}>
                  <SharePie pie={p} size={112} />
                  <PieLegend pie={p} small onOpen={setOpenId} />
                </span>
              )}
            </li>
            );
          })}
          {mine.map((r) => {
            const t = typeById.get(r.type_id);
            const own = !!characterId && r.character_id === characterId;
            const n = Number(r.amount);
            const bar = t?.unit === '%' && n >= 0 && n <= 100;
            return (
              <HoverHint key={r.id} text={own ? 'Just for you' : ''}><li style={{ gridColumn: bar ? '1 / -1' : undefined, background: cabinetTint(color, 0.08), borderRadius: 12, padding: bar ? '9px 12px 11px' : '11px 12px', minWidth: 0 }}>
                {bar ? (
                  <>
                    <span className="flex items-center" style={{ gap: 7 }}>
                      <span style={{ color: CK.redDeep, lineHeight: 0, flexShrink: 0 }}>{resourceIcon(t?.name ?? '', 18)}</span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, color: CK.ink, overflowWrap: 'anywhere' }}>{t?.name}</span>
                      <b style={{ fontSize: 18, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{amount(n)}%</b>
                    </span>
                    <span aria-hidden style={{ display: 'block', height: 9, borderRadius: 99, marginTop: 7, background: cabinetTint(color, 0.18), overflow: 'hidden' }}>
                      <span style={{ display: 'block', height: '100%', width: `${n}%`, borderRadius: 99, background: color, transition: 'width 400ms' }} />
                    </span>
                  </>
                ) : (
                  <>
                    <span className="flex items-center" style={{ gap: 6, color: CK.redDeep }}>
                      <span style={{ lineHeight: 0, flexShrink: 0 }}>{resourceIcon(t?.name ?? '', 22)}</span>
                      <b style={{ fontSize: 24, lineHeight: 1.1, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: CK.ink, overflowWrap: 'anywhere' }}>{amount(n)}</b>
                    </span>
                    <span style={{ display: 'block', marginTop: 3, fontSize: 12.5, lineHeight: 1.25, fontWeight: 600, color: CK.inkSoft, overflowWrap: 'anywhere' }}>
                      {t?.name ?? 'Resource'}{t?.unit ? ` (${t.unit})` : ''}
                    </span>
                    {isFromMap(t) && <span style={{ display: 'block', marginTop: 4 }}><FromMap /></span>}
                  </>
                )}
              </li></HoverHint>
            );
          })}
        </ul>
      )}
      {slice?.s.resource && (
        <ResourceHistoryDialog resource={{ id: slice.s.resource.id, amount: slice.s.resource.amount }} typeName={`${slice.p.type.name}, ${slice.s.name}`} unit={slice.p.type.unit} color={slice.s.color} onClose={() => setOpenId(null)} />
      )}
    </section>
  );
}
