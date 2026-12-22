'use client';
// Gavelling Crisis: "Add a resource". A picker of single ready-made resources (name, icon, measure, starting value), one at a time
// (owner, 14 Dec 2026: no bundles). Click one, change its measure or starting value if you like, pick the cabinet (or every cabinet) and
// add. The picker stays open so the next resource is one click away; Done closes it. A type that already exists by name is never made
// twice: it is only added to cabinets that do not have it yet.

import { useMemo, useState } from 'react';
import { Check, LayoutTemplate, Plus } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, type CrisisRef } from '@/lib/crisis/api';
import { RESOURCE_GROUPS, RESOURCE_PRESETS, type ResourcePreset, type TemplateScope } from '@/lib/crisis/resourceTemplates';
import { isFromMap } from '@/lib/crisis/resourceKinds';
import type { Cabinet, Character, Resource, ResourceType } from '@/lib/crisis/types';
import { Btn, Card, CardTitle, CK, cabinetTint, fieldStyle, resourceIcon, Segmented } from '../../crisisKit';
import SpecialResourcePanel from './SpecialResourcePanel';
import { planLines, runTemplateLines, type PlanLine } from './resourceApi';

type GroupFilter = 'all' | (typeof RESOURCE_GROUPS)[number];

export default function ResourceTemplates({ refx, types, resources, cabinets, characters, presetCabinet, onCustom, onClose, onChanged }: {
  refx: CrisisRef; types: ResourceType[]; resources: Resource[]; cabinets: Cabinet[]; characters: Character[];
  /** A cabinet to add to from the start (the button on a cabinet's column). */
  presetCabinet?: string | null;
  /** "Your own": the page opens its own "Add a resource type". */
  onCustom: () => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [group, setGroup] = useState<GroupFilter>('all');
  const [picked, setPicked] = useState<ResourcePreset | null>(null);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [amount, setAmount] = useState('');
  const [scope, setScope] = useState<TemplateScope>('cabinet');
  const [target, setTarget] = useState<string>(presetCabinet ?? 'all');
  const [busy, setBusy] = useState(false);

  const targetCabinets = useMemo(() => (target === 'all' ? cabinets : cabinets.filter((c) => c.id === target)), [target, cabinets]);

  // Which presets are already fully in place for the chosen cabinets (a check on the tile, nothing left to add).
  const done = useMemo(() => {
    const set = new Set<string>();
    for (const preset of RESOURCE_PRESETS) {
      if (preset.kind) { if (types.some((t) => t.name.trim().toLowerCase() === preset.name.toLowerCase())) set.add(preset.name); continue; }
      const line: PlanLine = { key: preset.name, name: preset.name, unit: preset.unit, scope: preset.scope, amount: preset.amount };
      const [pl] = planLines([line], types, resources, targetCabinets, characters);
      if (pl.existing && pl.rows.length === 0) set.add(preset.name);
    }
    return set;
  }, [types, resources, targetCabinets, characters]);

  const pick = (preset: ResourcePreset) => {
    setPicked(preset); setName(preset.name); setUnit(preset.unit); setAmount(String(preset.amount)); setScope(preset.scope);
  };

  const existing = useMemo(() => types.find((t) => t.name.trim().toLowerCase() === name.trim().toLowerCase()) ?? null, [types, name]);
  const effScope: TemplateScope = existing ? existing.scope : scope;
  const line: PlanLine | null = picked && name.trim()
    ? { key: 'one', name, unit, scope: effScope, amount: amount.trim() === '' ? NaN : Number(amount) }
    : null;
  const badAmount = !!line && !Number.isFinite(line.amount);
  const planned = useMemo(
    () => (line && Number.isFinite(line.amount) ? planLines([line], types, resources, targetCabinets, characters)[0] : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [picked, name, unit, amount, effScope, types, resources, targetCabinets, characters],
  );
  const nothingToAdd = !!planned && !!planned.existing && planned.rows.length === 0;

  const add = async () => {
    if (!line || busy || badAmount || nothingToAdd) return;
    setBusy(true);
    try {
      const r = await runTemplateLines(refx, [line], targetCabinets, characters);
      notifyOk(`${line.name.trim()} added${r.resourcesAdded > 1 ? ` to ${r.resourcesAdded} places` : ''}`, 'crisis-resource');
      onChanged();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not add the resource.'), 'crisis-resource');
      onChanged();
    } finally { setBusy(false); }
  };

  const shown = RESOURCE_PRESETS.filter((x) => group === 'all' || x.group === group);
  const targetOptions = [{ value: 'all', label: 'Every cabinet' }, ...cabinets.map((c) => ({ value: c.id, label: c.name }))];
  const label = { display: 'block', margin: '0 0 4px', fontSize: 12, fontWeight: 700, color: CK.inkSoft } as const;

  return (
    <Card warm style={{ marginBottom: 14 }}>
      <CardTitle
        icon={<LayoutTemplate size={17} strokeWidth={1.5} aria-hidden />}
        right={(
          <span className="inline-flex items-center gap-2">
            <Btn tone="ghost" size="sm" icon={<Plus size={14} strokeWidth={1.5} aria-hidden />} onClick={onCustom}>Your own</Btn>
            <Btn tone="ghost" size="sm" onClick={onClose}>Done</Btn>
          </span>
        )}
      >
        Add a Resource
      </CardTitle>

      <div className="flex flex-wrap" style={{ gap: 6, margin: '0 0 10px' }} role="group" aria-label="Kind of resource">
        {(['all', ...RESOURCE_GROUPS] as GroupFilter[]).map((g) => {
          const on = group === g;
          return (
            <button
              key={g}
              type="button"
              aria-pressed={on}
              onClick={() => setGroup(g)}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform"
              style={{ border: 0, cursor: 'pointer', borderRadius: 99, padding: '5px 12px', fontSize: 12.5, fontWeight: 700, fontFamily: CK.font, whiteSpace: 'nowrap', background: on ? CK.greenBtn : CK.card, color: on ? '#fff' : CK.inkSoft, boxShadow: on ? CK.shadowSm : `inset 0 0 0 1px ${CK.hair}` }}
            >
              {g === 'all' ? 'All' : g}
            </button>
          );
        })}
      </div>

      {/* Side by side on a wide screen; on a phone the chosen resource's panel drops below the list. */}
      <div className="flex flex-wrap" style={{ gap: 14, alignItems: 'flex-start' }}>
        {/* The list scrolls inside the card, so the page never grows with it. */}
        <div className="grid md:max-h-[calc(100dvh-330px)] md:overflow-y-auto" style={{ flex: '999 1 360px', minWidth: 0, gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 170px), 1fr))', minHeight: 220, padding: 2, alignContent: 'start' }}>
          {shown.map((x) => {
            const on = picked?.name === x.name;
            const have = done.has(x.name);
            return (
              <button
                key={x.name}
                type="button"
                onClick={() => pick(x)}
                aria-pressed={on}
                className="flex items-center text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.98] transition-transform"
                style={{ gap: 9, border: 0, cursor: 'pointer', borderRadius: 14, padding: '8px 10px', background: CK.card, fontFamily: CK.font, color: CK.ink, boxShadow: on ? `0 0 0 2px ${CK.red}` : CK.shadowSm, opacity: have && !on ? 0.6 : 1 }}
              >
                <span aria-hidden style={{ width: 34, height: 34, borderRadius: '50%', display: 'grid', placeItems: 'center', flex: 'none', color: CK.red, background: cabinetTint(CK.red, 0.1) }}>
                  {have ? <Check size={17} strokeWidth={1.8} /> : resourceIcon(x.name, 17)}
                </span>
                <span style={{ minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 13.5, fontWeight: 800, overflowWrap: 'anywhere' }}>{x.name}</b>
                  <span style={{ display: 'block', fontSize: 12, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{isFromMap(x) ? 'The map counts it' : `${x.amount.toLocaleString('en-US')}${x.unit === '%' ? '%' : ` ${x.unit}`}${x.kind === 'shared' ? ' to divide' : ''}`}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ flex: '1 1 280px', minWidth: 0, background: CK.card, borderRadius: 18, boxShadow: CK.shadowSm, padding: 14 }}>
          {!picked ? (
            <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>Pick a resource.</p>
          ) : picked.kind && picked.kind !== 'count' ? (
            <SpecialResourcePanel key={picked.name} refx={refx} preset={picked} types={types} cabinets={cabinets} onChanged={onChanged} />
          ) : (
            <div className="flex flex-col" style={{ gap: 10 }}>
              <div className="flex items-center" style={{ gap: 10 }}>
                <span aria-hidden style={{ width: 40, height: 40, borderRadius: '50%', display: 'grid', placeItems: 'center', flex: 'none', color: CK.red, background: cabinetTint(CK.red, 0.1) }}>{resourceIcon(name, 20)}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Name" style={{ ...fieldStyle, fontWeight: 800 }} />
              </div>
              <div className="grid" style={{ gap: 10, gridTemplateColumns: '1fr 1fr' }}>
                <label>
                  <span style={label}>Starting value</span>
                  <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Starting value" style={{ ...fieldStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }} />
                </label>
                <label>
                  <span style={label}>Measure</span>
                  <input value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={20} aria-label="Measure" style={fieldStyle} />
                </label>
              </div>
              <div>
                <span style={label}>Who holds it</span>
                <Segmented<TemplateScope>
                  ariaLabel={`Who holds ${name}`}
                  value={effScope}
                  onChange={(v) => { if (!existing) setScope(v); }}
                  options={[{ value: 'cabinet', label: 'Each cabinet' }, { value: 'character', label: 'Each character' }]}
                />
              </div>
              <div>
                <span style={label}>Add to</span>
                <GSelect value={target} onChange={setTarget} options={targetOptions} aria-label="Add to" />
              </div>
              {badAmount && <span role="alert" style={{ fontSize: 13, fontWeight: 700, color: CK.red }}>Type a number.</span>}
              {!badAmount && nothingToAdd && <span style={{ fontSize: 13, color: CK.inkSoft }}>Already added there.</span>}
              <div>
                <Btn tone="green" icon={<Plus size={15} strokeWidth={1.5} aria-hidden />} disabled={busy || badAmount || nothingToAdd || !line} onClick={() => { void add(); }}>
                  {busy ? 'Adding' : 'Add'}
                </Btn>
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
