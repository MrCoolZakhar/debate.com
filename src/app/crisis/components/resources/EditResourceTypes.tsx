'use client';
// Gavelling Crisis: "Names and measures", one tidy board of the resource types: icon, name and measure edited in place (a change saves when
// you leave the box or press Enter, and the row checks it landed), who holds it, and a remove with an in-place confirm that says what goes.

import { useState } from 'react';
import { Trash2, Ruler } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, saveResourceType, type CrisisRef } from '@/lib/crisis/api';
import { isFromMap } from '@/lib/crisis/resourceKinds';
import type { Resource, ResourceType } from '@/lib/crisis/types';
import { Btn, Card, CardTitle, CK, cabinetTint, resourceIcon } from '../../crisisKit';
import { ConfirmInline } from '../command/setupKit';
import { deleteResourceType } from './resourceApi';

const plain = {
  border: 0, background: 'transparent', fontFamily: CK.font, color: CK.ink, borderRadius: 8, padding: '5px 8px', width: '100%', minWidth: 0,
} as const;

function TypeRow({ refx, type, amounts, onChanged }: { refx: CrisisRef; type: ResourceType; amounts: number; onChanged: () => void }) {
  const [name, setName] = useState(type.name);
  const [unit, setUnit] = useState(type.unit ?? '');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  // A saved or changed type refreshes the untouched boxes only: the row is never remounted under someone typing in it.
  const [seen, setSeen] = useState({ name: type.name, unit: type.unit ?? '' });
  if (seen.name !== type.name || seen.unit !== (type.unit ?? '')) {
    setSeen({ name: type.name, unit: type.unit ?? '' });
    if (name === seen.name || name.trim() === type.name) setName(type.name);
    if (unit === seen.unit || unit.trim() === (type.unit ?? '')) setUnit(type.unit ?? '');
  }

  const save = async () => {
    const n = name.trim();
    const u = unit.trim();
    if (n === type.name && u === (type.unit ?? '')) return;
    if (!n) { notifyErr('Give the resource a name.', 'crisis-resource'); setName(type.name); return; }
    setBusy(true);
    try {
      await saveResourceType(refx, type.id, { name: n, unit: u || null });
      notifyOk(`${n} saved`, 'crisis-resource');
      onChanged();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not save the resource.'), 'crisis-resource');
      setName(type.name); setUnit(type.unit ?? '');
    } finally { setBusy(false); }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await deleteResourceType(refx, type.id);
      notifyOk(`${type.name} removed`, 'crisis-resource');
      onChanged();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not remove the resource.'), 'crisis-resource');
      setBusy(false);
    }
  };

  const commitKey = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); };

  return (
    <li style={{ background: CK.card, borderRadius: 16, boxShadow: CK.shadowSm, padding: '8px 10px', opacity: busy ? 0.7 : 1 }}>
      <div className="flex items-center" style={{ gap: 10 }}>
        <span aria-hidden style={{ width: 38, height: 38, borderRadius: '50%', display: 'grid', placeItems: 'center', flex: 'none', color: CK.red, background: cabinetTint(CK.red, 0.1) }}>{resourceIcon(name || type.name, 19)}</span>
        <div className="grid" style={{ gap: 8, gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', flex: 1, minWidth: 0 }}>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => { void save(); }}
            onKeyDown={commitKey}
            maxLength={60}
            aria-label={`Name of ${type.name}`}
            className="focus:outline-none focus:ring-2 focus:ring-[#1B3828]/40"
            style={{ ...plain, fontSize: 14.5, fontWeight: 800, background: CK.well }}
          />
          <input
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            onBlur={() => { void save(); }}
            onKeyDown={commitKey}
            maxLength={20}
            placeholder="Measure"
            aria-label={`Measure of ${type.name}`}
            className="focus:outline-none focus:ring-2 focus:ring-[#1B3828]/40"
            style={{ ...plain, fontSize: 13.5, fontWeight: 600, background: CK.well }}
          />
        </div>
        <span style={{ flex: 'none', fontSize: 12, fontWeight: 600, color: CK.inkSoft, whiteSpace: 'nowrap' }}>{isFromMap(type) ? 'From the map' : type.kind === 'shared' ? 'Shared total' : type.scope === 'cabinet' ? 'Each cabinet' : 'Each character'}</span>
        <button
          type="button"
          onClick={() => setAsk(true)}
          disabled={busy || ask}
          aria-label={`Remove ${type.name}`}
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.95] transition-transform disabled:opacity-50"
          style={{ border: 0, cursor: 'pointer', width: 32, height: 32, borderRadius: 10, display: 'grid', placeItems: 'center', flex: 'none', background: 'transparent', color: CK.danger }}
        >
          <Trash2 size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      {ask && (
        <ConfirmInline
          style={{ marginTop: 8 }}
          text={`Remove ${type.name}? ${amounts > 0
            ? `This takes away its ${amounts} ${amounts === 1 ? 'amount' : 'amounts'} on cabinets and characters, with the history of every change. Nothing else is touched. This cannot be undone.`
            : 'Nothing holds it yet, so nothing else changes.'}`}
          confirmLabel="Remove it"
          keepLabel="Keep it"
          busy={busy}
          onConfirm={() => { void remove(); }}
          onCancel={() => setAsk(false)}
        />
      )}
    </li>
  );
}

export default function EditResourceTypes({ refx, types, resources, onClose, onChanged }: {
  refx: CrisisRef; types: ResourceType[]; resources: Resource[]; onClose: () => void; onChanged: () => void;
}) {
  return (
    <Card warm style={{ marginBottom: 14 }}>
      <CardTitle icon={<Ruler size={17} strokeWidth={1.5} aria-hidden />} right={<Btn tone="ghost" size="sm" onClick={onClose}>Done</Btn>}>Names and Measures</CardTitle>
      {types.length === 0 ? <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>No resource types yet.</p> : (
        <ul className="md:max-h-[calc(100dvh-240px)] md:overflow-y-auto" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 440px), 1fr))' }}>
          {types.map((t) => <TypeRow key={t.id} refx={refx} type={t} amounts={resources.filter((r) => r.type_id === t.id).length} onChanged={onChanged} />)}
        </ul>
      )}
    </Card>
  );
}
