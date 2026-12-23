'use client';
// Gavelling Crisis: the change log as one row at the top of Resources (Peter, 22 Dec 2026), the newest first, so the cabinets keep the
// room under it. It slides sideways; "See all" opens the whole list with every reason and who did it.

import { useState } from 'react';
import { History } from 'lucide-react';
import type { Resource, ResourceType } from '@/lib/crisis/types';
import { Avatar, Btn, Card, CK, agoLabel, resourceIcon, waitLabel } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import CrisisDialog from '../delegate/CrisisDialog';
import { signed } from './ResourceTile';

export interface LogRow { id: string; resource_id: string; delta: number; amount_after: number; reason: string | null; member_id: string | null; created_at: string }

const IN_ROW = 14;

export default function ChangeStrip({ rows, types, resources, now }: { rows: LogRow[]; types: ResourceType[]; resources: Resource[]; now: number }) {
  const { core } = useCrisis();
  const [open, setOpen] = useState(false);
  const about = (l: LogRow) => {
    const r = resources.find((x) => x.id === l.resource_id);
    const person = r?.character_id ? core.characters.find((c) => c.id === r.character_id) : undefined;
    const cab = core.cabinets.find((c) => c.id === (r?.cabinet_id ?? person?.cabinet_id));
    const who = person ? { name: person.name, src: person.picture_url } : cab ? { name: cab.short_name || cab.name, src: cab.logo_url } : null;
    return { type: types.find((t) => t.id === r?.type_id)?.name ?? 'Removed resource', who, color: cab?.color ?? CK.red };
  };
  const tone = (n: number) => (n < 0 ? CK.danger : CK.ok);

  return (
    <Card className="res-strip" style={{ padding: '3px 10px 3px 16px', display: 'flex', alignItems: 'center', gap: '4px 14px', flex: 'none', marginBottom: 12 }}>
      <h2 className="inline-flex items-center" style={{ margin: 0, gap: 8, flex: 'none', fontSize: 15, fontWeight: 800, color: CK.ink }}>
        <History size={17} strokeWidth={1.5} aria-hidden style={{ color: CK.red }} />Change Log
      </h2>
      {rows.length === 0 ? <p style={{ margin: 0, padding: '8px 0', fontSize: 13.5, color: CK.inkSoft }}>No changes yet.</p> : (
        <>
          <ul className="res-strip-row" style={{ listStyle: 'none', margin: 0, padding: '6px 24px 6px 4px',  display: 'flex', gap: 22, flex: 1, minWidth: 0, overflowX: 'auto', scrollbarWidth: 'none', maskImage: 'linear-gradient(90deg, #000 calc(100% - 36px), transparent)' }}>
            {rows.slice(0, IN_ROW).map((l) => {
              const a = about(l);
              return (
                <li key={l.id} className="flex items-center" style={{ gap: 9, flex: 'none' }}>
                  {a.who && <Avatar name={a.who.name} src={a.who.src} size={34} color={a.color} />}
                  <span style={{ whiteSpace: 'nowrap', lineHeight: 1.25 }}>
                    <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, color: CK.ink }}><b style={{ fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: tone(Number(l.delta)) }}>{signed(Number(l.delta))}</b> {a.type}</span>
                    <span style={{ display: 'block', fontSize: 12, color: CK.inkSoft }}>{a.who ? `${a.who.name}, ` : ''}{agoLabel(l.created_at, now)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <Btn tone="ghost" size="sm" style={{ flex: 'none', marginLeft: 'auto' }} onClick={() => setOpen(true)}>See all {rows.length}</Btn>
        </>
      )}
      {open && (
        <CrisisDialog title="Change Log" onClose={() => setOpen(false)} width={620}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 14 }}>
            {rows.map((l) => {
              const a = about(l);
              const by = core.members.find((m) => m.id === l.member_id)?.display_name;
              return (
                <li key={l.id} className="flex items-start" style={{ gap: 12 }}>
                  {a.who ? <Avatar name={a.who.name} src={a.who.src} size={40} color={a.color} /> : <span aria-hidden style={{ width: 40, display: 'grid', placeItems: 'center', color: CK.red }}>{resourceIcon(a.type, 20)}</span>}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700, color: CK.ink, overflowWrap: 'anywhere' }}><b style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: tone(Number(l.delta)) }}>{signed(Number(l.delta))}</b> {a.type}{a.who ? `, ${a.who.name}` : ''}</span>
                    <span style={{ display: 'block', fontSize: 13, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{l.reason ?? 'No reason given'}{by ? `, by ${by}` : ''}</span>
                  </span>
                  <span style={{ flex: 'none', fontSize: 12.5, fontWeight: 600, color: CK.inkSoft, whiteSpace: 'nowrap' }}>{waitLabel(l.created_at, now)}</span>
                </li>
              );
            })}
          </ul>
        </CrisisDialog>
      )}
    </Card>
  );
}
