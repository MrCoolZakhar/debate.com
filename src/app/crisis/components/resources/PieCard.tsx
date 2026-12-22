'use client';
// Gavelling Crisis: one shared total (or the land on the map) as a big pie with who has what beside it. Staff with the power move a slice
// from one side to another in place; land has no such button, because the map sets it.

import { useState } from 'react';
import { ArrowRightLeft, Map as MapIcon } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, moveShare, type CrisisRef } from '@/lib/crisis/api';
import { biggestOther, pieOf, sliceAmount } from '@/lib/crisis/resourceKinds';
import type { Cabinet, Resource, ResourceType } from '@/lib/crisis/types';
import { Btn, Card, CK, fieldStyle, resourceIcon } from '../../crisisKit';
import ResourceHistoryDialog from './ResourceHistoryDialog';
import { PieLegend, SharePie } from './SharePie';

const NOBODY = 'nobody';

/** "From the map", said once beside a number nobody types. */
export function FromMap() {
  return (
    <HoverHint text="The map sets this number. Change the map and it follows.">
      <span className="inline-flex items-center" style={{ gap: 4, fontSize: 11.5, fontWeight: 700, color: CK.inkSoft, whiteSpace: 'nowrap' }}>
        <MapIcon size={13} strokeWidth={1.5} aria-hidden style={{ color: CK.red }} />From the map
      </span>
    </HoverHint>
  );
}

export default function PieCard({ refx, type, resources, cabinets, canEdit, size, onChanged }: {
  refx: CrisisRef; type: ResourceType; resources: Resource[]; cabinets: Cabinet[]; canEdit: boolean;
  /** Left out: the pie takes the height of its place in the column. */
  size?: number; onChanged: () => void;
}) {
  const pie = pieOf(type, resources, cabinets);
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [fromPick, setFromPick] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const history = pie.slices.find((s) => s.resource?.id === historyId);

  const from = fromPick ?? (biggestOther(type.id, to, resources) || NOBODY);
  const have = pie.slices.find((s) => s.key === (from === NOBODY ? 'rest' : from))?.amount ?? 0;
  const sides = [
    ...cabinets.map((c) => ({ value: c.id, label: c.short_name || c.name, icon: <i aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', background: c.color, display: 'inline-block' }} /> })),
    { value: NOBODY, label: 'Nobody', icon: <i aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', background: '#D9D2C3', display: 'inline-block' }} /> },
  ];

  const start = () => { setTo(cabinets[0]?.id ?? ''); setFromPick(null); setText(''); setReason(''); setHint(null); setOpen(true); };
  const save = async () => {
    const n = Number(text);
    if (!Number.isFinite(n) || n <= 0) { setHint('Type how much moves.'); return; }
    if (from === to) { setHint('Pick two different sides.'); return; }
    if (n > have) { setHint(`Only ${sliceAmount(type, have)} is there to take.`); return; }
    if (!reason.trim()) { setHint('Say why it changed.'); return; }
    setBusy(true);
    try {
      await moveShare(refx, type.id, from === NOBODY ? null : from, to === NOBODY ? null : to, n, reason.trim());
      notifyOk(`${type.name} changed`, 'crisis-resource');
      setOpen(false);
      onChanged();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not move the share.'), 'crisis-resource');
    } finally { setBusy(false); }
  };

  return (
    <Card className={size ? undefined : `res-pie${open ? ' res-pie-open' : ''}`} style={{ padding: '12px 14px 14px', display: 'flex', flexDirection: 'column', ...(size ? { flex: 'none' } : {}) }}>
      <div className="flex items-center" style={{ gap: 8, marginBottom: 6, minHeight: 30, flex: 'none' }}>
        <span aria-hidden style={{ color: CK.red, lineHeight: 0, flex: 'none' }}>{resourceIcon(type.name, 19)}</span>
        <h2 style={{ margin: 0, flex: 1, minWidth: 0, fontSize: 16, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{type.name}</h2>
        {type.kind === 'land' ? <FromMap />
          : canEdit && !open && cabinets.length > 0 && <Btn tone="ghost" size="sm" icon={<ArrowRightLeft size={14} strokeWidth={1.5} aria-hidden />} onClick={start}>Move</Btn>}
      </div>
      <div className="flex items-center" style={{ gap: 16, flex: '1 1 auto', minHeight: 0 }}>
        {size ? <SharePie pie={pie} size={open ? Math.min(size, 110) : size} logo={30} hot={hot} onHot={setHot} />
          : <span className="res-pie-box"><SharePie pie={pie} size="min(100cqw, 100cqh)" logo={32} hot={hot} onHot={setHot} /></span>}
        <PieLegend pie={pie} onOpen={setHistoryId} hot={hot} onHot={setHot} />
      </div>
      {open && (
        <div className="flex flex-col" style={{ gap: 8, marginTop: 12 }}>
          {/* One under the other: side by side, a cabinet's name broke in two. */}
          <div className="grid items-center" style={{ gap: 6, gridTemplateColumns: 'auto minmax(0, 1fr)', fontSize: 13, fontWeight: 700, color: CK.inkSoft }}>
            <span>From</span>
            <GSelect value={from} options={sides} onChange={(v) => { setFromPick(v); setHint(null); }} aria-label="Taken from" />
            <span>To</span>
            <GSelect value={to} options={sides} onChange={(v) => { setTo(v); setHint(null); }} aria-label="Goes to" />
          </div>
          <input type="number" min={0} value={text} placeholder={`How much${type.unit ? ` (${type.unit})` : ''}`} aria-label="How much moves" onChange={(e) => { setText(e.target.value); setHint(null); }} style={{ ...fieldStyle, fontVariantNumeric: 'tabular-nums' }} />
          <input value={reason} maxLength={300} placeholder="Why it changed (required)" aria-label="Reason" onChange={(e) => { setReason(e.target.value); setHint(null); }} style={fieldStyle} />
          {hint && <span role="alert" style={{ fontSize: 12.5, fontWeight: 700, color: CK.red }}>{hint}</span>}
          <div className="flex gap-2">
            <Btn tone="green" size="sm" disabled={busy} onClick={() => { void save(); }}>Move it</Btn>
            <Btn tone="ghost" size="sm" onClick={() => setOpen(false)}>Back</Btn>
          </div>
        </div>
      )}
      {history?.resource && (
        <ResourceHistoryDialog resource={{ id: history.resource.id, amount: history.resource.amount }} typeName={`${type.name}, ${history.name}`} unit={type.unit} color={history.color} onClose={() => setHistoryId(null)} />
      )}
    </Card>
  );
}
