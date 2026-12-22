'use client';
// Gavelling Crisis: the right side of "Add a Resource" for the two kinds that are not a plain amount (Peter, 22 Dec 2026). A shared total:
// how much there is and what each cabinet starts with, with the pie drawn as you type. A number from the map: only its name and, for
// units, which ones count. Both are made for every cabinet at once.

import { useState } from 'react';
import { Map as MapIcon, Plus } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { addSpecialResource, crisisError, type CrisisRef } from '@/lib/crisis/api';
import { pieOf } from '@/lib/crisis/resourceKinds';
import type { ResourcePreset } from '@/lib/crisis/resourceTemplates';
import type { Cabinet, ResourceType, UnitKind } from '@/lib/crisis/types';
import { Btn, CK, cabinetTint, fieldStyle, resourceIcon } from '../../crisisKit';
import { SharePie } from './SharePie';

const UNIT_CHOICES: Array<[UnitKind, string]> = [
  ['army', 'Army'], ['navy', 'Navy'], ['sub', 'Submarines'], ['air', 'Aircraft'], ['missile', 'Missiles'], ['base', 'Bases'], ['spy', 'Spies'], ['custom', 'Your own units'],
];
const label = { display: 'block', margin: '0 0 4px', fontSize: 12, fontWeight: 700, color: CK.inkSoft } as const;

/** The total in equal parts, in whole numbers; what does not divide stays with nobody. */
function even(total: number, cabinets: Cabinet[]): Record<string, string> {
  const each = cabinets.length && total > 0 ? Math.floor(total / cabinets.length) : 0;
  return Object.fromEntries(cabinets.map((c) => [c.id, String(each)]));
}

export default function SpecialResourcePanel({ refx, preset, types, cabinets, onChanged }: {
  refx: CrisisRef; preset: ResourcePreset; types: ResourceType[]; cabinets: Cabinet[]; onChanged: () => void;
}) {
  const kind = preset.kind === 'land' || preset.kind === 'units' ? preset.kind : 'shared';
  const [name, setName] = useState(preset.name);
  const [unit, setUnit] = useState(preset.unit);
  const [totalText, setTotalText] = useState(String(preset.amount));
  const [start, setStart] = useState(() => even(preset.amount, cabinets));
  const [touched, setTouched] = useState(false);
  const [kinds, setKinds] = useState<UnitKind[]>(preset.unitKinds ?? []);
  const [busy, setBusy] = useState(false);

  const total = Number(totalText);
  const amounts = Object.fromEntries(cabinets.map((c) => [c.id, Number(start[c.id] ?? 0)]));
  const sum = Object.values(amounts).reduce((a, b) => a + b, 0);
  const taken = types.some((t) => t.name.trim().toLowerCase() === name.trim().toLowerCase());
  const problem = !name.trim() ? 'Give the resource a name.'
    : taken ? 'There is already a resource with this name.'
    : kind === 'units' && !kinds.length ? 'Pick at least one kind of unit.'
    : kind === 'shared' && !(total > 0) ? 'Type a total above zero.'
    : kind === 'shared' && Object.values(amounts).some((n) => !Number.isFinite(n) || n < 0) ? 'A slice cannot be below zero.'
    : kind === 'shared' && sum > total ? `The slices add up to ${sum.toLocaleString('en-US')}, more than the total.`
    : null;

  const draft: ResourceType = { id: 'draft', crisis_id: refx.id, name: name.trim() || 'Resource', unit: unit || null, scope: 'cabinet', sort: 0, kind, total: total > 0 ? total : 0 };
  const pie = pieOf(draft, cabinets.map((c) => ({ id: c.id, crisis_id: refx.id, type_id: 'draft', character_id: null, cabinet_id: c.id, amount: Math.max(0, amounts[c.id] || 0), updated_at: '' })), cabinets);

  const add = async () => {
    if (problem || busy) return;
    setBusy(true);
    try {
      await addSpecialResource(refx, { name: name.trim(), unit: unit.trim() || null, kind, ...(kind === 'shared' ? { total, start: amounts } : {}), ...(kind === 'units' ? { unitKinds: kinds } : {}) });
      notifyOk(`${name.trim()} added`, 'crisis-resource');
      onChanged();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not add the resource.'), 'crisis-resource');
    } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col" style={{ gap: 10 }}>
      <div className="flex items-center" style={{ gap: 10 }}>
        <span aria-hidden style={{ width: 40, height: 40, borderRadius: '50%', display: 'grid', placeItems: 'center', flex: 'none', color: CK.red, background: cabinetTint(CK.red, 0.1) }}>{resourceIcon(name, 20)}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Name" style={{ ...fieldStyle, fontWeight: 800 }} />
      </div>

      {kind === 'shared' ? (
        <>
          <div className="grid" style={{ gap: 10, gridTemplateColumns: '1fr 1fr' }}>
            <label><span style={label}>Total to divide</span>
              <input type="number" min={0} value={totalText} aria-label="Total to divide" style={{ ...fieldStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
                onChange={(e) => { setTotalText(e.target.value); if (!touched) setStart(even(Number(e.target.value), cabinets)); }} />
            </label>
            <label><span style={label}>Measure</span>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={20} aria-label="Measure" style={fieldStyle} />
            </label>
          </div>
          <div>
            <span style={{ display: 'grid', placeItems: 'center', marginBottom: 10 }}><SharePie pie={pie} size={120} /></span>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
              {cabinets.map((c) => (
                <li key={c.id}>
                  <label className="flex items-center" style={{ gap: 7 }}>
                    <i aria-hidden style={{ width: 11, height: 11, borderRadius: '50%', background: c.color, flex: 'none' }} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, overflowWrap: 'anywhere' }}>{c.short_name || c.name}</span>
                    <input type="number" min={0} value={start[c.id] ?? ''} aria-label={`${c.name} starts with`} onChange={(e) => { setTouched(true); setStart((s) => ({ ...s, [c.id]: e.target.value })); }}
                      style={{ ...fieldStyle, width: 74, padding: '5px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }} />
                  </label>
                </li>
              ))}
              {total > sum && <li style={{ fontSize: 12.5, fontWeight: 600, color: CK.inkSoft }}>Nobody has {(Math.round((total - sum) * 100) / 100).toLocaleString('en-US')} yet</li>}
            </ul>
          </div>
        </>
      ) : (
        <>
          {kind === 'units' && (
            <div>
              <span style={label}>What it counts</span>
              <span className="flex flex-wrap" style={{ gap: 6 }}>
                {UNIT_CHOICES.map(([k, word]) => {
                  const on = kinds.includes(k);
                  return (
                    <button key={k} type="button" aria-pressed={on} onClick={() => setKinds((v) => (on ? v.filter((x) => x !== k) : [...v, k]))}
                      className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform"
                      style={{ border: 0, cursor: 'pointer', borderRadius: 8, padding: '5px 10px', fontSize: 12.5, fontWeight: 700, fontFamily: CK.font, background: on ? CK.greenBtn : CK.well, color: on ? '#fff' : CK.inkSoft }}>{word}</button>
                  );
                })}
              </span>
            </div>
          )}
          <p className="flex items-start" style={{ margin: 0, gap: 8, fontSize: 13.5, color: CK.inkSoft }}>
            <MapIcon size={17} strokeWidth={1.5} aria-hidden style={{ color: CK.red, flex: 'none', marginTop: 1 }} />
            {kind === 'land' ? 'The map sets this for every cabinet. Move a border and it follows. Nobody can type it.' : 'The map sets this for every cabinet. Change a unit and it follows. Nobody can type it.'}
          </p>
        </>
      )}
      {problem && <span role="alert" style={{ fontSize: 13, fontWeight: 700, color: taken ? CK.inkSoft : CK.red }}>{problem}</span>}
      <div>
        <Btn tone="green" icon={<Plus size={15} strokeWidth={1.5} aria-hidden />} disabled={busy || !!problem} onClick={() => { void add(); }}>{busy ? 'Adding' : 'Add for every cabinet'}</Btn>
      </div>
    </div>
  );
}
